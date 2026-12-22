export type EntityId = string;

export type ISODateString = string;

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface HealthCheckData {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: ISODateString;
  uptimeSeconds: number;
  database: {
    status: 'connected' | 'disconnected' | 'connecting' | 'disconnecting';
  };
}

export type HealthCheckResponse = ApiResponse<HealthCheckData>;
