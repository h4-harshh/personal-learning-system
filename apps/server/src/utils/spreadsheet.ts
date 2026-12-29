import ExcelJS from 'exceljs';
import { AppError } from './app-error.js';

export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_IMPORT_ROWS = 500;

const EXPORT_FORMULA_PREFIX_RE = /^(=|@|\+[A-Za-z(=]|-[A-Za-z(=]|\t|\r)/;
const IMPORT_FORMULA_PREFIX_RE = /^(=|@|\+[A-Za-z(=]|-[A-Za-z(=])/;

export function sanitizeCellForExport(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  const str = String(value);
  if (EXPORT_FORMULA_PREFIX_RE.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function isUntrustedFormulaCell(raw: unknown): boolean {
  if (raw && typeof raw === 'object' && ('formula' in raw || 'sharedFormula' in raw)) {
    return true;
  }
  if (typeof raw === 'string' && IMPORT_FORMULA_PREFIX_RE.test(raw.trim())) {
    return true;
  }
  return false;
}

export interface ParsedSpreadsheet {
  headers: string[];
  rows: { rowNumber: number; values: Record<string, string>; formulaColumns: string[] }[];
}

function parseCsvMatrix(text: string): string[][] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      if (row.some((cell) => cell.trim() !== '')) {
        matrix.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new AppError(400, 'MALFORMED_CSV', 'Malformed CSV: unclosed quoted field');
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== '')) {
    matrix.push(row);
  }

  return matrix;
}

export function parseCsvBuffer(buffer: Buffer): ParsedSpreadsheet {
  const text = buffer.toString('utf8');
  const matrix = parseCsvMatrix(text);
  if (matrix.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'The uploaded CSV file is empty');
  }

  const headers = matrix[0]!.map((h) => h.trim());
  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new AppError(
      400,
      'TOO_MANY_ROWS',
      `Import exceeds maximum limit of ${MAX_IMPORT_ROWS} rows`,
    );
  }

  const rows = dataRows.map((cells, idx) => {
    const values: Record<string, string> = {};
    const formulaColumns: string[] = [];
    headers.forEach((header, colIdx) => {
      if (!header) return;
      const cell = (cells[colIdx] ?? '').trim();
      if (isUntrustedFormulaCell(cell)) {
        formulaColumns.push(header);
      }
      values[header] = cell;
    });
    return {
      rowNumber: idx + 2,
      values,
      formulaColumns,
    };
  });

  return { headers, rows };
}

function cellValueToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    // Preserve date-only values when midnight UTC, otherwise preserve full ISO timestamp
    const iso = val.toISOString();
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso;
  }
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') return val.text.trim();
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text).join('').trim();
    }
    if ('result' in val && val.result !== undefined) {
      return String(val.result).trim();
    }
    return '';
  }
  return String(val).trim();
}

export async function parseXlsxBuffer(buffer: Buffer): Promise<ParsedSpreadsheet> {
  const workbook = new ExcelJS.Workbook();
  try {
    // @ts-expect-error Buffer generic mismatch between Node types and exceljs
    await workbook.xlsx.load(buffer);
  } catch {
    throw new AppError(400, 'MALFORMED_XLSX', 'Invalid or corrupted Excel (.xlsx) file');
  }

  const worksheet = workbook.worksheets[0];
  if (!worksheet || worksheet.rowCount === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'The uploaded Excel file has no data rows');
  }

  const headerRow = worksheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    headers[colNumber - 1] = cellValueToString(cell.value);
  });

  if (headers.filter(Boolean).length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'Excel header row is empty');
  }

  const rows: ParsedSpreadsheet['rows'] = [];
  for (let r = 2; r <= worksheet.rowCount; r += 1) {
    const excelRow = worksheet.getRow(r);
    const values: Record<string, string> = {};
    const formulaColumns: string[] = [];
    let hasAnyValue = false;

    for (let c = 0; c < headers.length; c += 1) {
      const header = headers[c];
      if (!header) continue;
      const rawVal = excelRow.getCell(c + 1).value;
      const strVal = cellValueToString(rawVal);
      if (strVal !== '') hasAnyValue = true;
      if (isUntrustedFormulaCell(rawVal) || isUntrustedFormulaCell(strVal)) {
        formulaColumns.push(header);
      }
      values[header] = strVal;
    }

    if (hasAnyValue) {
      rows.push({ rowNumber: r, values, formulaColumns });
      if (rows.length > MAX_IMPORT_ROWS) {
        throw new AppError(
          400,
          'TOO_MANY_ROWS',
          `Import exceeds maximum limit of ${MAX_IMPORT_ROWS} rows`,
        );
      }
    }
  }

  return { headers: headers.filter(Boolean), rows };
}

function escapeCsvCell(val: unknown): string {
  const safe = sanitizeCellForExport(val);
  const str = String(safe);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeToCsv(headers: string[], rows: Record<string, unknown>[]): Buffer {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return Buffer.from(`\uFEFF${lines.join('\r\n')}`, 'utf8');
}

export async function serializeToXlsx(
  sheetName: string,
  headers: string[],
  rows: Record<string, unknown>[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers);
  sheet.getRow(1).font = { bold: true };

  for (const row of rows) {
    sheet.addRow(headers.map((h) => sanitizeCellForExport(row[h])));
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
