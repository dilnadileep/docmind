import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  Subscription,
  debounceTime,
  distinctUntilChanged,
} from 'rxjs';
import {
  DocumentItem,
  DocumentSortBy,
  SortOrder,
} from '../../../core/models/document.model';
import { AlertBannerComponent } from '../../../shared/components/alert-banner/alert-banner.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { DocumentsActions } from '../../../store/documents/documents.actions';
import {
  selectDeletingDocumentId,
  selectDocumentItems,
  selectDocumentsError,
  selectDocumentsLoading,
  selectDocumentsQuery,
  selectDocumentsTotal,
  selectHasProcessingDocuments,
} from '../../../store/documents/documents.selectors';
import { UploadDialogComponent } from '../upload-dialog/upload-dialog.component';

@Component({
  selector: 'app-documents-list',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    AlertBannerComponent,
    ConfirmDialogComponent,
    LoadingSpinnerComponent,
    UploadDialogComponent,
  ],
  templateUrl: './documents-list.component.html',
  styleUrl: './documents-list.component.css',
})
export class DocumentsListComponent implements OnInit, OnDestroy {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly store = inject(Store);

  readonly items$ = this.store.select(selectDocumentItems);
  readonly total$ = this.store.select(selectDocumentsTotal);
  readonly query$ = this.store.select(selectDocumentsQuery);
  readonly loading$ = this.store.select(selectDocumentsLoading);
  readonly deletingId$ = this.store.select(selectDeletingDocumentId);
  readonly error$ = this.store.select(selectDocumentsError);
  readonly hasProcessing$ = this.store.select(selectHasProcessingDocuments);

  readonly searchControl = this.fb.control('');
  readonly sortControl = this.fb.control('created_at:desc');

  showUploadDialog = false;
  documentPendingDelete: DocumentItem | null = null;

  private readonly subscriptions = new Subscription();

  ngOnInit(): void {
    this.store.dispatch(DocumentsActions.loadDocuments());

    this.subscriptions.add(
      this.searchControl.valueChanges
        .pipe(debounceTime(300), distinctUntilChanged())
        .subscribe((search) => {
          this.store.dispatch(
            DocumentsActions.updateQuery({
              query: { search, page: 1 },
            }),
          );
        }),
    );

    this.subscriptions.add(
      this.sortControl.valueChanges.subscribe((value) => {
        const [sortBy, sortOrder] = value.split(':') as [DocumentSortBy, SortOrder];
        this.store.dispatch(
          DocumentsActions.updateQuery({
            query: { sortBy, sortOrder, page: 1 },
          }),
        );
      }),
    );

    this.subscriptions.add(
      this.hasProcessing$.pipe(distinctUntilChanged()).subscribe((hasProcessing) => {
        if (hasProcessing) {
          this.store.dispatch(DocumentsActions.startPolling());
        } else {
          this.store.dispatch(DocumentsActions.stopPolling());
        }
      }),
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.store.dispatch(DocumentsActions.stopPolling());
  }

  openUploadDialog(): void {
    this.showUploadDialog = true;
  }

  closeUploadDialog(): void {
    this.showUploadDialog = false;
  }

  requestDelete(doc: DocumentItem): void {
    this.documentPendingDelete = doc;
  }

  cancelDelete(): void {
    this.documentPendingDelete = null;
  }

  confirmDelete(): void {
    if (!this.documentPendingDelete) {
      return;
    }
    this.store.dispatch(
      DocumentsActions.deleteDocument({
        id: this.documentPendingDelete.id,
        redirectToList: false,
      }),
    );
    this.documentPendingDelete = null;
  }

  changePage(page: number): void {
    this.store.dispatch(DocumentsActions.updateQuery({ query: { page } }));
  }

  retryLoad(): void {
    this.store.dispatch(DocumentsActions.loadDocuments());
  }

  totalPages(total: number, pageSize: number): number {
    return Math.max(1, Math.ceil(total / pageSize));
  }

  formatSize(bytes: number): string {
    if (bytes < 1024) {
      return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
