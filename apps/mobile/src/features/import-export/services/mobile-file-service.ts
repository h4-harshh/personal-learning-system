import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  sanitizeFilename,
  type SelectedImportFile,
  validateSelectedImportFile,
} from '../utils/import-export-helpers';

export async function pickImportSpreadsheetFile(): Promise<
  { ok: true; file: SelectedImportFile | null } | { ok: false; error: string }
> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      'text/csv',
      'text/comma-separated-values',
      'application/csv',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      '*/*',
    ],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || result.assets.length === 0) {
    return { ok: true, file: null };
  }

  const asset = result.assets[0];
  if (!asset) {
    return { ok: true, file: null };
  }
  const validationError = validateSelectedImportFile({
    name: asset.name,
    size: asset.size,
  });
  if (validationError) {
    return { ok: false, error: validationError };
  }

  return {
    ok: true,
    file: {
      uri: asset.uri,
      name: asset.name,
      size: asset.size,
      mimeType: asset.mimeType,
    },
  };
}

export async function saveAndShareBinaryFile(input: {
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}): Promise<{ uri: string; shared: boolean }> {
  const safeName = sanitizeFilename(input.filename);
  const targetFile = new File(Paths.cache, safeName);

  if (targetFile.exists) {
    targetFile.delete();
  }
  targetFile.create({ intermediates: true, overwrite: true });
  targetFile.write(input.bytes);

  if (!targetFile.exists) {
    throw new Error('Failed to write exported file to device storage.');
  }

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(targetFile.uri, {
      mimeType: input.mimeType,
      dialogTitle: safeName,
    });
  }

  return {
    uri: targetFile.uri,
    shared: canShare,
  };
}
