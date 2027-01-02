import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ApiClientError, createApiClient } from '@pls/api-client';
import type { ImportPreviewResponse, ImportPreviewResult } from '@pls/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockFileState, shareAsyncMock, isAvailableAsyncMock } = vi.hoisted(() => ({
  mockFileState: {
    exists: false,
    written: null as Uint8Array | null,
    throwOnWrite: false,
  },
  shareAsyncMock: vi.fn(async () => undefined),
  isAvailableAsyncMock: vi.fn(async () => true),
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

vi.mock('expo-network', () => ({
  getNetworkStateAsync: vi.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  addNetworkStateListener: vi.fn(() => ({ remove: vi.fn() })),
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

vi.mock('expo-document-picker', () => ({
  getDocumentAsync: vi.fn(),
}));

vi.mock('expo-file-system/legacy', () => ({
  FileSystemUploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
  uploadAsync: vi.fn(async () => ({ status: 200, body: '{}', headers: {} })),
}));

vi.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(_base: unknown, name?: string) {
      this.uri = name ? `file:///cache/${name}` : 'file:///cache/mock.csv';
    }
    get exists() {
      return mockFileState.exists;
    }
    delete() {
      mockFileState.exists = false;
      mockFileState.written = null;
    }
    create() {
      mockFileState.exists = true;
    }
    write(bytes: Uint8Array) {
      if (mockFileState.throwOnWrite) {
        mockFileState.exists = false;
        throw new Error('Disk full');
      }
      mockFileState.written = bytes;
      mockFileState.exists = true;
    }
  }
  return {
    File: MockFile,
    Paths: { cache: 'file:///cache' },
  };
});

vi.mock('expo-sharing', () => ({
  isAvailableAsync: isAvailableAsyncMock,
  shareAsync: shareAsyncMock,
}));

import {
  saveAndShareBinaryFile,
  uploadImportSpreadsheet,
} from './features/import-export/services/mobile-file-service';
import { NetworkRequestError } from './lib/api';
import {
  buildExportFilename,
  buildImportFormData,
  buildTemplateFilename,
  getMimeTypeForFormat,
  MAX_IMPORT_FILE_BYTES,
  summarizeImportPreview,
  validateSelectedImportFile,
} from './features/import-export/utils/import-export-helpers';

describe('M5.12 mobile import & export', () => {
  beforeEach(() => {
    mockFileState.exists = false;
    mockFileState.written = null;
    mockFileState.throwOnWrite = false;
    shareAsyncMock.mockClear();
    isAvailableAsyncMock.mockClear();
  });

  it('validates CSV and Excel import files and rejects unsupported, empty, or oversized files', () => {
    expect(validateSelectedImportFile({ name: 'plan.csv', size: 1024 })).toBeNull();
    expect(validateSelectedImportFile({ name: 'plan.xlsx', size: 2048 })).toBeNull();
    expect(validateSelectedImportFile({ name: 'notes.txt', size: 100 })).not.toBeNull();
    expect(validateSelectedImportFile({ name: 'empty.csv', size: 0 })).not.toBeNull();
    expect(
      validateSelectedImportFile({ name: 'huge.xlsx', size: MAX_IMPORT_FILE_BYTES + 1 }),
    ).not.toBeNull();
  });

  it('builds FormData with file field and summarizes import preview counts', () => {
    const formData = buildImportFormData({
      uri: 'file:///cache/plan.csv',
      name: 'plan.csv',
      mimeType: 'text/csv',
    });
    expect(formData.get('file')).toBeTruthy();

    const preview: ImportPreviewResult = {
      valid: false,
      totalRows: 5,
      summary: {
        roadmapsToCreate: 1,
        topicsToCreate: 2,
        tasksToCreate: 3,
        duplicateCount: 1,
      },
      rows: [],
      errors: [
        { row: 2, column: 'taskTitle', message: 'Required' },
        { row: 2, column: 'priority', message: 'Invalid' },
        { row: 4, column: 'dueDate', message: 'Invalid date' },
      ],
      duplicates: [
        {
          row: 3,
          kind: 'existing_task',
          title: 'Setup DB',
          message: 'Task already exists',
        },
      ],
    };

    expect(summarizeImportPreview(preview)).toEqual({
      totalRows: 5,
      validRows: 3,
      invalidRows: 2,
      duplicateCount: 1,
    });
  });

  it('builds correct export and template filenames and MIME types', () => {
    const fixedDate = new Date('2027-01-02T12:00:00.000Z');
    expect(buildExportFilename('tasks', 'csv', null, fixedDate)).toBe(
      'tasks-export-2027-01-02.csv',
    );
    expect(buildExportFilename('notes', 'xlsx', null, fixedDate)).toBe(
      'notes-export-2027-01-02.xlsx',
    );
    expect(buildExportFilename('revisions', 'csv', '../bad/revisions.csv', fixedDate)).toBe(
      '.._bad_revisions.csv',
    );
    expect(buildTemplateFilename('xlsx', null)).toBe('learning-plan-template.xlsx');
    expect(getMimeTypeForFormat('csv')).toBe('text/csv');
    expect(getMimeTypeForFormat('xlsx')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
  });

  it('downloads binary export and template responses via apiClient without using response.blob()', async () => {
    const csvBytes = new TextEncoder().encode('title,status\nStudy,todo');
    const fetchMock = vi.fn(async () => {
      return new Response(csvBytes, {
        status: 200,
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="tasks-export.csv"',
        },
      });
    });

    const client = createApiClient({
      baseUrl: 'https://api.example.com',
      fetchImpl: fetchMock,
    });

    const exported = await client.exportDataBytes('tasks', 'csv');
    expect(exported.filename).toBe('tasks-export.csv');
    expect(exported.contentType).toContain('text/csv');
    expect(new TextDecoder().decode(exported.bytes)).toBe('title,status\nStudy,todo');

    const errorClient = createApiClient({
      baseUrl: 'https://api.example.com',
      fetchImpl: vi.fn(async () =>
        new Response(
          JSON.stringify({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Session expired' },
          }),
          { status: 401, headers: { 'content-type': 'application/json' } },
        ),
      ),
    });

    await expect(errorClient.downloadTemplateBytes('xlsx')).rejects.toBeInstanceOf(ApiClientError);
  });

  it('writes exported bytes to Android cache and invokes Sharing.shareAsync, failing cleanly on write error', async () => {
    const bytes = new Uint8Array([80, 75, 3, 4]);
    const res = await saveAndShareBinaryFile({
      bytes,
      filename: 'notes-export-2027-01-02.xlsx',
      mimeType: getMimeTypeForFormat('xlsx'),
    });

    expect(res.uri).toBe('file:///cache/notes-export-2027-01-02.xlsx');
    expect(res.shared).toBe(true);
    expect(mockFileState.written).toEqual(bytes);
    expect(shareAsyncMock).toHaveBeenCalledWith(
      'file:///cache/notes-export-2027-01-02.xlsx',
      {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: 'notes-export-2027-01-02.xlsx',
      },
    );

    mockFileState.throwOnWrite = true;
    await expect(
      saveAndShareBinaryFile({
        bytes,
        filename: 'fail.csv',
        mimeType: 'text/csv',
      }),
    ).rejects.toThrow('Disk full');
  });

  it('uploads CSV and XLSX preview requests without manual Content-Type, refreshes on 401, and distinguishes API errors from network errors', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; name: string }> = [];
    const previewBody: ImportPreviewResponse = {
      success: true,
      data: {
        valid: true,
        totalRows: 2,
        summary: {
          roadmapsToCreate: 1,
          topicsToCreate: 1,
          tasksToCreate: 2,
          duplicateCount: 0,
        },
        rows: [],
        errors: [],
        duplicates: [],
      },
    };

    const refreshMock = vi.fn(async () => 'fresh-token');
    let attempt = 0;

    const csvRes = await uploadImportSpreadsheet<ImportPreviewResponse>(
      '/api/v1/import-export/import/preview',
      { uri: 'file:///cache/plan.csv', name: 'plan.csv', mimeType: 'text/csv' },
      {
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        getHeaders: () => ({
          Authorization: 'Bearer expired-token',
          'x-client-platform': 'mobile',
        }),
        refreshAccessToken: refreshMock,
        executeUpload: async (url, file, headers) => {
          attempt += 1;
          calls.push({ url, headers, name: file.name });
          if (attempt === 1) {
            return { status: 401, body: JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }) };
          }
          return { status: 200, body: JSON.stringify(previewBody) };
        },
      },
    );

    expect(csvRes.data.totalRows).toBe(2);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(calls[0]?.url).toBe('https://pls-server-ffmx.onrender.com/api/v1/import-export/import/preview');
    expect(calls[0]?.headers['Content-Type']).toBeUndefined();
    expect(calls[1]?.headers.Authorization).toBe('Bearer fresh-token');

    await expect(
      uploadImportSpreadsheet<ImportPreviewResponse>(
        '/api/v1/import-export/import/preview',
        { uri: 'file:///cache/plan.xlsx', name: 'plan.xlsx' },
        {
          baseUrl: 'https://pls-server-ffmx.onrender.com',
          getHeaders: () => ({ 'x-client-platform': 'mobile' }),
          refreshAccessToken: async () => null,
          executeUpload: async () => ({
            status: 400,
            body: JSON.stringify({
              success: false,
              error: { code: 'INVALID_SPREADSHEET', message: 'Missing required column' },
            }),
          }),
        },
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: 'Missing required column',
    });

    await expect(
      uploadImportSpreadsheet<ImportPreviewResponse>(
        '/api/v1/import-export/import/preview',
        { uri: 'file:///cache/plan.csv', name: 'plan.csv' },
        {
          baseUrl: 'https://pls-server-ffmx.onrender.com',
          getHeaders: () => ({ 'x-client-platform': 'mobile' }),
          refreshAccessToken: async () => null,
          executeUpload: async () => {
            throw new Error('Socket closed');
          },
        },
      ),
    ).rejects.toBeInstanceOf(NetworkRequestError);
  });

  it('exposes the shared Import action in the main tabs header layout', () => {
    const layoutSource = readFileSync(resolve(process.cwd(), 'app/(tabs)/_layout.tsx'), 'utf8');
    expect(layoutSource).toContain("router.push('/import-export?section=import'");
    expect(layoutSource).toContain('accessibilityLabel="Import learning plan"');
  });
});
