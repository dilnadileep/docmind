import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, convertToParamMap, provideRouter } from '@angular/router';
import { Store, provideStore } from '@ngrx/store';
import { BehaviorSubject } from 'rxjs';
import { DocumentItem } from '../../../core/models/document.model';
import { DocumentsActions } from '../../../store/documents/documents.actions';
import {
  DOCUMENTS_FEATURE_KEY,
  documentsReducer,
} from '../../../store/documents/documents.reducer';
import { DocumentDetailsComponent } from './document-details.component';

describe('DocumentDetailsComponent', () => {
  let fixture: ComponentFixture<DocumentDetailsComponent>;
  let component: DocumentDetailsComponent;
  let store: Store;
  let queryParamMap$: BehaviorSubject<ParamMap>;

  const readyDocument: DocumentItem = {
    id: 'doc-1',
    user_id: 'user-1',
    title: 'RAG Architecture',
    filename: 'rag.pdf',
    size_bytes: 4096,
    page_count: 3,
    chunk_count: 6,
    status: 'ready',
    error_message: null,
    created_at: '2026-12-15T10:00:00Z',
  };

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject<ParamMap>(convertToParamMap({}));

    await TestBed.configureTestingModule({
      imports: [DocumentDetailsComponent],
      providers: [
        provideRouter([]),
        provideStore({ [DOCUMENTS_FEATURE_KEY]: documentsReducer }),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: 'doc-1' }),
            },
            queryParamMap: queryParamMap$.asObservable(),
          },
        },
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(DocumentDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should display chunk count and load page 1 preview for ready documents', () => {
    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();

    store.dispatch(DocumentsActions.loadDocumentSuccess({ document: readyDocument }));
    fixture.detectChanges();

    expect(dispatchSpy).toHaveBeenCalledWith(
      DocumentsActions.loadDocumentPage({ documentId: 'doc-1', pageNumber: 1 }),
    );

    store.dispatch(
      DocumentsActions.loadDocumentPageSuccess({
        page: {
          document_id: 'doc-1',
          page_number: 1,
          page_count: 3,
          text: 'Page one extracted text',
        },
      }),
    );
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Chunks');
    expect(text).toContain('6');
    expect(text).toContain('Page 1 of 3');
    expect(text).toContain('Page one extracted text');

    component.nextPage('doc-1', 3);
    expect(dispatchSpy).toHaveBeenCalledWith(
      DocumentsActions.loadDocumentPage({ documentId: 'doc-1', pageNumber: 2 }),
    );
  });

  it('should open the requested page when page query parameter is provided', () => {
    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();
    queryParamMap$.next(convertToParamMap({ page: '2' }));

    store.dispatch(DocumentsActions.loadDocumentSuccess({ document: readyDocument }));
    fixture.detectChanges();

    expect(component.currentPage).toBe(2);
    expect(dispatchSpy).toHaveBeenCalledWith(
      DocumentsActions.loadDocumentPage({ documentId: 'doc-1', pageNumber: 2 }),
    );
  });

  it('should display error message alert for failed documents', () => {
    store.dispatch(
      DocumentsActions.loadDocumentSuccess({
        document: {
          ...readyDocument,
          status: 'failed',
          chunk_count: 0,
          error_message: 'No extractable text found (the PDF may be scanned images)',
        },
      }),
    );
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('No extractable text found (the PDF may be scanned images)');
    expect(text).not.toContain('Page Text Preview');
  });

  it('should display page preview error state', () => {
    store.dispatch(DocumentsActions.loadDocumentSuccess({ document: readyDocument }));
    store.dispatch(DocumentsActions.loadDocumentPageFailure({ error: 'Page not found' }));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Page not found');
  });
});
