import { AsyncPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Actions, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import { Subscription } from 'rxjs';
import { AlertBannerComponent } from '../../../shared/components/alert-banner/alert-banner.component';
import { DialogA11yDirective } from '../../../shared/directives/dialog-a11y.directive';
import { DocumentsActions } from '../../../store/documents/documents.actions';
import {
  selectDocumentsUploadError,
  selectDocumentsUploadProgress,
  selectDocumentsUploading,
} from '../../../store/documents/documents.selectors';

export const MAX_UPLOAD_MB = 10;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export function validatePdfFile(file: File): string | null {
  const hasPdfExtension = file.name.toLowerCase().endsWith('.pdf');
  const hasValidMime =
    file.type === '' || file.type.toLowerCase() === 'application/pdf';

  if (!hasPdfExtension || !hasValidMime) {
    return 'Only PDF files (.pdf) are allowed.';
  }
  if (file.size === 0) {
    return 'The selected PDF file is empty.';
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `File size exceeds the ${MAX_UPLOAD_MB} MB limit.`;
  }
  return null;
}

@Component({
  selector: 'app-upload-dialog',
  standalone: true,
  imports: [AsyncPipe, ReactiveFormsModule, AlertBannerComponent, DialogA11yDirective],
  templateUrl: './upload-dialog.component.html',
  styleUrl: './upload-dialog.component.css',
})
export class UploadDialogComponent implements OnInit, OnDestroy {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(Store);
  private readonly actions$ = inject(Actions);

  readonly closed = output<void>();

  readonly uploading$ = this.store.select(selectDocumentsUploading);
  readonly uploadProgress$ = this.store.select(selectDocumentsUploadProgress);
  readonly uploadError$ = this.store.select(selectDocumentsUploadError);

  readonly titleControl = this.fb.control('');

  selectedFile: File | null = null;
  validationError: string | null = null;
  isDragOver = false;

  private successSub: Subscription | null = null;

  ngOnInit(): void {
    this.store.dispatch(DocumentsActions.resetUploadState());
    this.successSub = this.actions$
      .pipe(ofType(DocumentsActions.uploadDocumentSuccess))
      .subscribe(() => {
        this.closed.emit();
      });
  }

  ngOnDestroy(): void {
    this.successSub?.unsubscribe();
    this.store.dispatch(DocumentsActions.resetUploadState());
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver = false;
    const file = event.dataTransfer?.files.item(0) ?? null;
    if (file) {
      this.handleSelectedFile(file);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    if (file) {
      this.handleSelectedFile(file);
    }
  }

  handleSelectedFile(file: File): void {
    this.store.dispatch(DocumentsActions.clearErrors());
    const error = validatePdfFile(file);
    if (error) {
      this.selectedFile = null;
      this.validationError = error;
      return;
    }

    this.validationError = null;
    this.selectedFile = file;
    if (!this.titleControl.value.trim()) {
      this.titleControl.setValue(file.name.replace(/\.pdf$/i, ''));
    }
  }

  onUpload(): void {
    if (!this.selectedFile || this.validationError) {
      return;
    }
    this.store.dispatch(
      DocumentsActions.uploadDocument({
        file: this.selectedFile,
        title: this.titleControl.value.trim() || undefined,
      }),
    );
  }

  onClose(): void {
    this.closed.emit();
  }

  formatBytes(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
