import {
  DocumentItem,
  DocumentPageResponse,
  DocumentQueryParams,
} from '../../core/models/document.model';

export interface DocumentsState {
  items: ReadonlyArray<DocumentItem>;
  total: number;
  query: DocumentQueryParams;
  selectedDocument: DocumentItem | null;
  pagePreview: DocumentPageResponse | null;
  pagePreviewLoading: boolean;
  pagePreviewError: string | null;
  loading: boolean;
  uploading: boolean;
  uploadProgress: number;
  deletingId: string | null;
  error: string | null;
  uploadError: string | null;
}

export const initialDocumentsState: DocumentsState = {
  items: [],
  total: 0,
  query: {
    page: 1,
    pageSize: 10,
    search: '',
    sortBy: 'created_at',
    sortOrder: 'desc',
  },
  selectedDocument: null,
  pagePreview: null,
  pagePreviewLoading: false,
  pagePreviewError: null,
  loading: false,
  uploading: false,
  uploadProgress: 0,
  deletingId: null,
  error: null,
  uploadError: null,
};
