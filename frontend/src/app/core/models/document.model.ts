export type DocumentStatus = 'processing' | 'ready' | 'failed';
export type DocumentSortBy = 'created_at' | 'title';
export type SortOrder = 'asc' | 'desc';

export interface DocumentItem {
  id: string;
  user_id: string;
  title: string;
  filename: string;
  size_bytes: number;
  page_count: number | null;
  chunk_count: number | null;
  status: DocumentStatus;
  error_message: string | null;
  created_at: string;
}

export interface DocumentListResponse {
  items: ReadonlyArray<DocumentItem>;
  total: number;
  page: number;
  page_size: number;
}

export interface DocumentPageResponse {
  document_id: string;
  page_number: number;
  page_count: number;
  text: string;
}

export interface DocumentQueryParams {
  page: number;
  pageSize: number;
  search: string;
  sortBy: DocumentSortBy;
  sortOrder: SortOrder;
}

export type UploadProgressEvent =
  | { type: 'progress'; progress: number }
  | { type: 'complete'; document: DocumentItem };
