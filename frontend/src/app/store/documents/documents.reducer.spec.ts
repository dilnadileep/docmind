import { DocumentItem } from '../../core/models/document.model';
import { DocumentsActions } from './documents.actions';
import { documentsReducer } from './documents.reducer';
import { initialDocumentsState } from './documents.state';

describe('documentsReducer', () => {
  const sampleDoc: DocumentItem = {
    id: 'doc-1',
    user_id: 'user-1',
    title: 'Annual Report',
    filename: 'annual-report.pdf',
    size_bytes: 2048,
    page_count: 12,
    chunk_count: 18,
    status: 'ready',
    error_message: null,
    created_at: '2026-12-15T10:00:00Z',
  };

  it('should return initial state for unknown actions', () => {
    expect(documentsReducer(undefined, { type: 'Unknown' })).toEqual(initialDocumentsState);
  });

  it('should handle loadDocuments, loadDocumentsSuccess, and loadDocumentsFailure', () => {
    const loading = documentsReducer(initialDocumentsState, DocumentsActions.loadDocuments());
    expect(loading.loading).toBeTrue();
    expect(loading.error).toBeNull();

    const loaded = documentsReducer(
      loading,
      DocumentsActions.loadDocumentsSuccess({
        response: {
          items: [sampleDoc],
          total: 1,
          page: 1,
          page_size: 10,
        },
      }),
    );
    expect(loaded.loading).toBeFalse();
    expect(loaded.items).toEqual([sampleDoc]);
    expect(loaded.total).toBe(1);

    const failed = documentsReducer(
      loading,
      DocumentsActions.loadDocumentsFailure({ error: 'Network error' }),
    );
    expect(failed.loading).toBeFalse();
    expect(failed.error).toBe('Network error');
  });

  it('should update query parameters', () => {
    const updated = documentsReducer(
      initialDocumentsState,
      DocumentsActions.updateQuery({
        query: { search: 'report', sortBy: 'title', sortOrder: 'asc', page: 2 },
      }),
    );
    expect(updated.query.search).toBe('report');
    expect(updated.query.sortBy).toBe('title');
    expect(updated.query.sortOrder).toBe('asc');
    expect(updated.query.page).toBe(2);
  });

  it('should handle upload lifecycle and progress updates', () => {
    const file = new File(['%PDF-1.4'], 'test.pdf', { type: 'application/pdf' });
    const uploading = documentsReducer(
      initialDocumentsState,
      DocumentsActions.uploadDocument({ file, title: 'Test' }),
    );
    expect(uploading.uploading).toBeTrue();
    expect(uploading.uploadProgress).toBe(0);

    const progress = documentsReducer(
      uploading,
      DocumentsActions.uploadProgress({ progress: 65 }),
    );
    expect(progress.uploadProgress).toBe(65);

    const uploaded = documentsReducer(
      progress,
      DocumentsActions.uploadDocumentSuccess({ document: sampleDoc }),
    );
    expect(uploaded.uploading).toBeFalse();
    expect(uploaded.uploadProgress).toBe(100);
    expect(uploaded.items[0]).toEqual(sampleDoc);
    expect(uploaded.total).toBe(1);

    const failed = documentsReducer(
      uploading,
      DocumentsActions.uploadDocumentFailure({ error: 'File too large' }),
    );
    expect(failed.uploading).toBeFalse();
    expect(failed.uploadError).toBe('File too large');
  });

  it('should handle deleteDocumentSuccess by removing item and clearing selectedDocument', () => {
    const withDoc = {
      ...initialDocumentsState,
      items: [sampleDoc],
      total: 1,
      selectedDocument: sampleDoc,
    };

    const deleting = documentsReducer(
      withDoc,
      DocumentsActions.deleteDocument({ id: sampleDoc.id }),
    );
    expect(deleting.deletingId).toBe(sampleDoc.id);

    const deleted = documentsReducer(
      deleting,
      DocumentsActions.deleteDocumentSuccess({ id: sampleDoc.id }),
    );
    expect(deleted.deletingId).toBeNull();
    expect(deleted.items.length).toBe(0);
    expect(deleted.total).toBe(0);
    expect(deleted.selectedDocument).toBeNull();
  });

  it('should handle loadDocumentPage, loadDocumentPageSuccess, and loadDocumentPageFailure', () => {
    const loading = documentsReducer(
      initialDocumentsState,
      DocumentsActions.loadDocumentPage({ documentId: 'doc-1', pageNumber: 1 }),
    );
    expect(loading.pagePreviewLoading).toBeTrue();
    expect(loading.pagePreviewError).toBeNull();

    const loaded = documentsReducer(
      loading,
      DocumentsActions.loadDocumentPageSuccess({
        page: {
          document_id: 'doc-1',
          page_number: 1,
          page_count: 12,
          text: 'Page 1 text',
        },
      }),
    );
    expect(loaded.pagePreviewLoading).toBeFalse();
    expect(loaded.pagePreview?.text).toBe('Page 1 text');

    const failed = documentsReducer(
      loading,
      DocumentsActions.loadDocumentPageFailure({ error: 'Page not found' }),
    );
    expect(failed.pagePreviewLoading).toBeFalse();
    expect(failed.pagePreviewError).toBe('Page not found');
  });
});
