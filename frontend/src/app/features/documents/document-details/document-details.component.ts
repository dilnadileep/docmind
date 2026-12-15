import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { Subscription, combineLatest, distinctUntilChanged, filter } from 'rxjs';
import { AlertBannerComponent } from '../../../shared/components/alert-banner/alert-banner.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { LoadingSpinnerComponent } from '../../../shared/components/loading-spinner/loading-spinner.component';
import { DocumentsActions } from '../../../store/documents/documents.actions';
import {
  selectDeletingDocumentId,
  selectDocumentsError,
  selectDocumentsLoading,
  selectPagePreview,
  selectPagePreviewError,
  selectPagePreviewLoading,
  selectSelectedDocument,
} from '../../../store/documents/documents.selectors';

@Component({
  selector: 'app-document-details',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    RouterLink,
    AlertBannerComponent,
    ConfirmDialogComponent,
    LoadingSpinnerComponent,
  ],
  templateUrl: './document-details.component.html',
  styleUrl: './document-details.component.css',
})
export class DocumentDetailsComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject(Store);

  readonly document$ = this.store.select(selectSelectedDocument);
  readonly loading$ = this.store.select(selectDocumentsLoading);
  readonly deletingId$ = this.store.select(selectDeletingDocumentId);
  readonly error$ = this.store.select(selectDocumentsError);
  readonly pagePreview$ = this.store.select(selectPagePreview);
  readonly pagePreviewLoading$ = this.store.select(selectPagePreviewLoading);
  readonly pagePreviewError$ = this.store.select(selectPagePreviewError);

  showConfirmDelete = false;
  currentPage = 1;
  private documentId: string | null = null;
  private readonly subscriptions = new Subscription();

  ngOnInit(): void {
    this.documentId = this.route.snapshot.paramMap.get('id');
    if (this.documentId) {
      this.store.dispatch(DocumentsActions.loadDocument({ id: this.documentId }));
    }

    this.subscriptions.add(
      combineLatest([
        this.document$.pipe(
          filter((doc): doc is NonNullable<typeof doc> => doc !== null),
          distinctUntilChanged((a, b) => a.id === b.id && a.status === b.status),
        ),
        this.route.queryParamMap,
      ]).subscribe(([doc, queryParams]) => {
        if (doc.status === 'ready' && (doc.page_count ?? 0) > 0) {
          const rawPage = Number(queryParams.get('page'));
          const maxPages = doc.page_count ?? 1;
          const targetPage =
            Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= maxPages
              ? rawPage
              : 1;
          this.loadPage(doc.id, targetPage);
        }
      }),
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.store.dispatch(DocumentsActions.clearSelectedDocument());
  }

  loadPage(documentId: string, pageNumber: number): void {
    this.currentPage = pageNumber;
    this.store.dispatch(
      DocumentsActions.loadDocumentPage({ documentId, pageNumber }),
    );
  }

  previousPage(documentId: string): void {
    if (this.currentPage > 1) {
      this.loadPage(documentId, this.currentPage - 1);
    }
  }

  nextPage(documentId: string, totalPages: number): void {
    if (this.currentPage < totalPages) {
      this.loadPage(documentId, this.currentPage + 1);
    }
  }

  requestDelete(): void {
    this.showConfirmDelete = true;
  }

  cancelDelete(): void {
    this.showConfirmDelete = false;
  }

  confirmDelete(id: string): void {
    this.showConfirmDelete = false;
    this.store.dispatch(
      DocumentsActions.deleteDocument({ id, redirectToList: true }),
    );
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
