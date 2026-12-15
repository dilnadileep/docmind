import { createFeatureSelector, createSelector } from '@ngrx/store';
import { DOCUMENTS_FEATURE_KEY } from './documents.reducer';
import { DocumentsState } from './documents.state';

export const selectDocumentsState = createFeatureSelector<DocumentsState>(DOCUMENTS_FEATURE_KEY);

export const selectDocumentItems = createSelector(
  selectDocumentsState,
  (state) => state.items,
);

export const selectDocumentsTotal = createSelector(
  selectDocumentsState,
  (state) => state.total,
);

export const selectDocumentsQuery = createSelector(
  selectDocumentsState,
  (state) => state.query,
);

export const selectSelectedDocument = createSelector(
  selectDocumentsState,
  (state) => state.selectedDocument,
);

export const selectPagePreview = createSelector(
  selectDocumentsState,
  (state) => state.pagePreview,
);

export const selectPagePreviewLoading = createSelector(
  selectDocumentsState,
  (state) => state.pagePreviewLoading,
);

export const selectPagePreviewError = createSelector(
  selectDocumentsState,
  (state) => state.pagePreviewError,
);

export const selectDocumentsLoading = createSelector(
  selectDocumentsState,
  (state) => state.loading,
);

export const selectDocumentsUploading = createSelector(
  selectDocumentsState,
  (state) => state.uploading,
);

export const selectDocumentsUploadProgress = createSelector(
  selectDocumentsState,
  (state) => state.uploadProgress,
);

export const selectDeletingDocumentId = createSelector(
  selectDocumentsState,
  (state) => state.deletingId,
);

export const selectDocumentsError = createSelector(
  selectDocumentsState,
  (state) => state.error,
);

export const selectDocumentsUploadError = createSelector(
  selectDocumentsState,
  (state) => state.uploadError,
);

export const selectHasProcessingDocuments = createSelector(
  selectDocumentItems,
  (items) => items.some((item) => item.status === 'processing'),
);
