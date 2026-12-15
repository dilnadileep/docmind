import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action, Store, provideStore } from '@ngrx/store';
import { Observable, Subject } from 'rxjs';
import { DocumentsActions } from '../../../store/documents/documents.actions';
import {
  DOCUMENTS_FEATURE_KEY,
  documentsReducer,
} from '../../../store/documents/documents.reducer';
import {
  MAX_UPLOAD_BYTES,
  UploadDialogComponent,
  validatePdfFile,
} from './upload-dialog.component';

describe('UploadDialogComponent', () => {
  let fixture: ComponentFixture<UploadDialogComponent>;
  let component: UploadDialogComponent;
  let store: Store;
  let actions$: Subject<Action>;

  beforeEach(async () => {
    actions$ = new Subject<Action>();

    await TestBed.configureTestingModule({
      imports: [UploadDialogComponent],
      providers: [
        provideStore({ [DOCUMENTS_FEATURE_KEY]: documentsReducer }),
        provideMockActions((): Observable<Action> => actions$.asObservable()),
      ],
    }).compileComponents();

    store = TestBed.inject(Store);
    fixture = TestBed.createComponent(UploadDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should reject non-PDF files', () => {
    const txtFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    expect(validatePdfFile(txtFile)).toBe('Only PDF files (.pdf) are allowed.');

    component.handleSelectedFile(txtFile);
    fixture.detectChanges();

    expect(component.selectedFile).toBeNull();
    expect(component.validationError).toBe('Only PDF files (.pdf) are allowed.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Only PDF files (.pdf) are allowed.',
    );
  });

  it('should reject empty PDF files', () => {
    const emptyPdf = new File([], 'empty.pdf', { type: 'application/pdf' });
    expect(validatePdfFile(emptyPdf)).toBe('The selected PDF file is empty.');
  });

  it('should reject files larger than 10 MB', () => {
    const oversized = new File(['%PDF'], 'huge.pdf', { type: 'application/pdf' });
    Object.defineProperty(oversized, 'size', { value: MAX_UPLOAD_BYTES + 1 });

    component.handleSelectedFile(oversized);
    fixture.detectChanges();

    expect(component.selectedFile).toBeNull();
    expect(component.validationError).toBe('File size exceeds the 10 MB limit.');
  });

  it('should accept a valid PDF, prefill title, and dispatch uploadDocument', () => {
    const dispatchSpy = spyOn(store, 'dispatch').and.callThrough();
    const validPdf = new File(['%PDF-1.4\n'], 'Architecture Guide.pdf', {
      type: 'application/pdf',
    });

    component.handleSelectedFile(validPdf);
    fixture.detectChanges();

    expect(component.validationError).toBeNull();
    expect(component.selectedFile).toBe(validPdf);
    expect(component.titleControl.value).toBe('Architecture Guide');

    component.onUpload();
    expect(dispatchSpy).toHaveBeenCalledWith(
      DocumentsActions.uploadDocument({
        file: validPdf,
        title: 'Architecture Guide',
      }),
    );
  });

  it('should display API upload errors from the store', () => {
    store.dispatch(
      DocumentsActions.uploadDocumentFailure({
        error: 'File does not have a valid PDF header',
      }),
    );
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'File does not have a valid PDF header',
    );
  });
});
