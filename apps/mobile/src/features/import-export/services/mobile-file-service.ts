import { ApiClientError } from '@pls/api-client';
import type { ApiErrorPayload, ApiErrorResponse } from '@pls/shared-types';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { mobileApi, NetworkRequestError } from '../../../lib/api';
import {
  buildImportFormData,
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

function parseErrorPayload(body: string, status: number): ApiErrorPayload {
  try {
    const parsed = JSON.parse(body) as Partial<ApiErrorResponse> | null;
    if (parsed?.error) {
      return parsed.error;
    }
  } catch {
    // Non-JSON response body
  }
  return {
    code: 'HTTP_ERROR',
    message: `Upload failed with status ${status}`,
  };
}

function uploadViaXhr(
  targetUrl: string,
  targetFile: SelectedImportFile,
  headers: Record<string, string>,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', targetUrl);

    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() !== 'content-type') {
        xhr.setRequestHeader(key, value);
      }
    }

    xhr.onload = () => {
      resolve({
        status: xhr.status,
        body: typeof xhr.responseText === 'string' ? xhr.responseText : '',
      });
    };
    xhr.onerror = () => {
      reject(new Error(`XHR upload error (status=${xhr.status})`));
    };
    xhr.ontimeout = () => {
      reject(new Error('XHR upload timed out'));
    };

    const formData = buildImportFormData(targetFile);
    xhr.send(formData);
  });
}

export async function uploadImportSpreadsheet<T>(
  path: string,
  file: SelectedImportFile,
  deps?: {
    baseUrl?: string;
    getHeaders?: () => Record<string, string>;
    refreshAccessToken?: () => Promise<string | null>;
    executeUpload?: (
      url: string,
      file: SelectedImportFile,
      headers: Record<string, string>,
    ) => Promise<{ status: number; body: string }>;
  },
): Promise<T> {
  const baseUrl = (deps?.baseUrl ?? mobileApi.baseUrl).replace(/\/+$/, '');
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const getHeaders = deps?.getHeaders ?? mobileApi.getHeaders;
  const refreshAccessToken = deps?.refreshAccessToken ?? mobileApi.refreshAccessToken;

  const runUpload = deps?.executeUpload ?? uploadViaXhr;

  const executeWithHeaders = async (headers: Record<string, string>) => {
    try {
      return await runUpload(url, file, {
        Accept: 'application/json',
        ...headers,
      });
    } catch (err) {
      const errName = err instanceof Error ? err.name : 'Error';
      const errMessage = err instanceof Error ? err.message : String(err);
      if (process.env.NODE_ENV !== 'test') {
        console.info(`[PLS Mobile API] !! POST ${url} ${errName}: ${errMessage}`);
      }
      throw new NetworkRequestError();
    }
  };

  let response = await executeWithHeaders(getHeaders());
  if (response.status === 401) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      response = await executeWithHeaders({
        ...getHeaders(),
        Authorization: `Bearer ${nextToken}`,
      });
    }
  }

  if (response.status < 200 || response.status >= 300) {
    throw new ApiClientError(
      response.status,
      parseErrorPayload(response.body, response.status),
    );
  }

  return JSON.parse(response.body) as T;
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
