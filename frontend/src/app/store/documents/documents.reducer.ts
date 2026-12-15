import { createFeature, createReducer, on } from '@ngrx/store';
import { DocumentsActions } from './documents.actions';
import { DocumentsState, initialDocumentsState } from './documents.state';

export const DOCUMENTS_FEATURE_KEY = 'documents';

export const documentsReducer = createReducer(
  initialDocumentsState,

  on(DocumentsActions.loadDocuments, (state): DocumentsState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(DocumentsActions.loadDocumentsSuccess, (state, { response }): DocumentsState => ({
    ...state,
    items: response.items,
    total: response.total,
    query: {
      ...state.query,
      page: response.page,
      pageSize: response.page_size,
    },
    loading: false,
    error: null,
  })),
  on(DocumentsActions.loadDocumentsFailure, (state, { error }): DocumentsState => ({
    ...state,
    loading: false,
    error,
  })),

  on(DocumentsActions.updateQuery, (state, { query }): DocumentsState => ({
    ...state,
    query: {
      ...state.query,
      ...query,
    },
  })),

  on(DocumentsActions.loadDocument, (state): DocumentsState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(DocumentsActions.loadDocumentSuccess, (state, { document }): DocumentsState => ({
    ...state,
    selectedDocument: document,
    loading: false,
    error: null,
  })),
  on(DocumentsActions.loadDocumentFailure, (state, { error }): DocumentsState => ({
    ...state,
    selectedDocument: null,
    loading: false,
    error,
  })),
  on(DocumentsActions.clearSelectedDocument, (state): DocumentsState => ({
    ...state,
    selectedDocument: null,
    pagePreview: null,
    pagePreviewLoading: false,
    pagePreviewError: null,
  })),

  on(DocumentsActions.loadDocumentPage, (state): DocumentsState => ({
    ...state,
    pagePreviewLoading: true,
    pagePreviewError: null,
  })),
  on(DocumentsActions.loadDocumentPageSuccess, (state, { page }): DocumentsState => ({
    ...state,
    pagePreview: page,
    pagePreviewLoading: false,
    pagePreviewError: null,
  })),
  on(DocumentsActions.loadDocumentPageFailure, (state, { error }): DocumentsState => ({
    ...state,
    pagePreviewLoading: false,
    pagePreviewError: error,
  })),
  on(DocumentsActions.clearPagePreview, (state): DocumentsState => ({
    ...state,
    pagePreview: null,
    pagePreviewLoading: false,
    pagePreviewError: null,
  })),

  on(DocumentsActions.uploadDocument, (state): DocumentsState => ({
    ...state,
    uploading: true,
    uploadProgress: 0,
    uploadError: null,
  })),
  on(DocumentsActions.uploadProgress, (state, { progress }): DocumentsState => ({
    ...state,
    uploadProgress: progress,
  })),
  on(DocumentsActions.uploadDocumentSuccess, (state, { document }): DocumentsState => ({
    ...state,
    items: [document, ...state.items],
    total: state.total + 1,
    uploading: false,
    uploadProgress: 100,
    uploadError: null,
  })),
  on(DocumentsActions.uploadDocumentFailure, (state, { error }): DocumentsState => ({
    ...state,
    uploading: false,
    uploadProgress: 0,
    uploadError: error,
  })),
  on(DocumentsActions.resetUploadState, (state): DocumentsState => ({
    ...state,
    uploading: false,
    uploadProgress: 0,
    uploadError: null,
  })),

  on(DocumentsActions.deleteDocument, (state, { id }): DocumentsState => ({
    ...state,
    deletingId: id,
    error: null,
  })),
  on(DocumentsActions.deleteDocumentSuccess, (state, { id }): DocumentsState => ({
    ...state,
    items: state.items.filter((doc) => doc.id !== id),
    total: Math.max(0, state.total - 1),
    selectedDocument: state.selectedDocument?.id === id ? null : state.selectedDocument,
    deletingId: null,
    error: null,
  })),
  on(DocumentsActions.deleteDocumentFailure, (state, { error }): DocumentsState => ({
    ...state,
    deletingId: null,
    error,
  })),

  on(DocumentsActions.clearErrors, (state): DocumentsState => ({
    ...state,
    error: null,
    uploadError: null,
  })),
);

export const documentsFeature = createFeature({
  name: DOCUMENTS_FEATURE_KEY,
  reducer: documentsReducer,
});
