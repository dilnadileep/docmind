import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action, Store, provideStore } from '@ngrx/store';
import { Observable, Subject, of } from 'rxjs';
import { DocumentItem } from '../../core/models/document.model';
import { DocumentsService } from '../../core/services/documents.service';
import { DocumentsActions } from './documents.actions';
import {
  DOCUMENTS_POLL_INTERVAL_MS,
  DocumentsEffects,
} from './documents.effects';
import { DOCUMENTS_FEATURE_KEY, documentsReducer } from './documents.reducer';

describe('DocumentsEffects polling', () => {
  let effects: DocumentsEffects;
  let actions$: Subject<Action>;
  let store: Store;
  let documentsServiceSpy: jasmine.SpyObj<DocumentsService>;

  const processingDoc: DocumentItem = {
    id: 'doc-1',
    user_id: 'user-1',
    title: 'Processing PDF',
    filename: 'doc.pdf',
    size_bytes: 1024,
    page_count: null,
    chunk_count: null,
    status: 'processing',
    error_message: null,
    created_at: '2026-12-15T10:00:00Z',
  };

  const readyDoc: DocumentItem = {
    ...processingDoc,
    status: 'ready',
    page_count: 5,
    chunk_count: 7,
  };

  beforeEach(() => {
    actions$ = new Subject<Action>();
    documentsServiceSpy = jasmine.createSpyObj<DocumentsService>('DocumentsService', [
      'listDocuments',
      'getDocument',
      'getDocumentPage',
      'uploadDocument',
      'deleteDocument',
    ]);
    documentsServiceSpy.listDocuments.and.returnValue(
      of({ items: [processingDoc], total: 1, page: 1, page_size: 10 }),
    );

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideStore({ [DOCUMENTS_FEATURE_KEY]: documentsReducer }),
        provideMockActions((): Observable<Action> => actions$.asObservable()),
        { provide: DocumentsService, useValue: documentsServiceSpy },
        DocumentsEffects,
      ],
    });

    effects = TestBed.inject(DocumentsEffects);
    store = TestBed.inject(Store);
  });

  it('should poll every 3 seconds while processing documents exist and stop when none are processing', fakeAsync(() => {
    store.dispatch(
      DocumentsActions.loadDocumentsSuccess({
        response: { items: [processingDoc], total: 1, page: 1, page_size: 10 },
      }),
    );

    const emitted: Action[] = [];
    const sub = effects.startPolling$.subscribe((action) => emitted.push(action));

    actions$.next(DocumentsActions.startPolling());
    tick(DOCUMENTS_POLL_INTERVAL_MS - 1);
    expect(emitted.length).toBe(0);

    tick(1);
    expect(emitted).toEqual([DocumentsActions.pollDocuments()]);

    tick(DOCUMENTS_POLL_INTERVAL_MS);
    expect(emitted.length).toBe(2);

    // Transition document to ready; next interval should stop polling.
    store.dispatch(
      DocumentsActions.loadDocumentsSuccess({
        response: { items: [readyDoc], total: 1, page: 1, page_size: 10 },
      }),
    );

    tick(DOCUMENTS_POLL_INTERVAL_MS * 2);
    expect(emitted.length).toBe(2);

    sub.unsubscribe();
  }));

  it('should stop polling immediately when stopPolling is dispatched', fakeAsync(() => {
    store.dispatch(
      DocumentsActions.loadDocumentsSuccess({
        response: { items: [processingDoc], total: 1, page: 1, page_size: 10 },
      }),
    );

    const emitted: Action[] = [];
    const sub = effects.startPolling$.subscribe((action) => emitted.push(action));

    actions$.next(DocumentsActions.startPolling());
    tick(DOCUMENTS_POLL_INTERVAL_MS);
    expect(emitted.length).toBe(1);

    actions$.next(DocumentsActions.stopPolling());
    tick(DOCUMENTS_POLL_INTERVAL_MS * 3);
    expect(emitted.length).toBe(1);

    sub.unsubscribe();
  }));
});
