import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Store } from '@ngrx/store';
import {
  catchError,
  exhaustMap,
  map,
  of,
  switchMap,
  takeUntil,
  takeWhile,
  tap,
  timer,
  withLatestFrom,
} from 'rxjs';
import { extractApiErrorMessage } from '../../core/services/auth.service';
import { DocumentsService } from '../../core/services/documents.service';
import { DocumentsActions } from './documents.actions';
import {
  selectDocumentsQuery,
  selectHasProcessingDocuments,
} from './documents.selectors';

export const DOCUMENTS_POLL_INTERVAL_MS = 3000;

@Injectable()
export class DocumentsEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly documentsService = inject(DocumentsService);
  private readonly router = inject(Router);

  readonly queryChange$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DocumentsActions.updateQuery),
      map(() => DocumentsActions.loadDocuments()),
    ),
  );

  readonly loadDocuments$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DocumentsActions.loadDocuments, DocumentsActions.pollDocuments),
      withLatestFrom(this.store.select(selectDocumentsQuery)),
      switchMap(([, query]) =>
        this.documentsService.listDocuments(query).pipe(
          map((response) => DocumentsActions.loadDocumentsSuccess({ response })),
          catchError((error: unknown) =>
            of(
              DocumentsActions.loadDocumentsFailure({
                error: extractApiErrorMessage(error, 'Failed to load documents.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly startPolling$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DocumentsActions.startPolling),
      switchMap(() =>
        timer(DOCUMENTS_POLL_INTERVAL_MS, DOCUMENTS_POLL_INTERVAL_MS).pipe(
          withLatestFrom(this.store.select(selectHasProcessingDocuments)),
          takeWhile(([, hasProcessing]) => hasProcessing),
          map(() => DocumentsActions.pollDocuments()),
          takeUntil(this.actions$.pipe(ofType(DocumentsActions.stopPolling))),
        ),
      ),
    ),
  );

  readonly loadDocument$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DocumentsActions.loadDocument),
      switchMap(({ id }) =>
        this.documentsService.getDocument(id).pipe(
          map((document) => DocumentsActions.loadDocumentSuccess({ document })),
          catchError((error: unknown) =>
            of(
              DocumentsActions.loadDocumentFailure({
                error: extractApiErrorMessage(error, 'Failed to load document details.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly loadDocumentPage$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DocumentsActions.loadDocumentPage),
      switchMap(({ documentId, pageNumber }) =>
        this.documentsService.getDocumentPage(documentId, pageNumber).pipe(
          map((page) => DocumentsActions.loadDocumentPageSuccess({ page })),
          catchError((error: unknown) =>
            of(
              DocumentsActions.loadDocumentPageFailure({
                error: extractApiErrorMessage(error, 'Failed to load page text.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly uploadDocument$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DocumentsActions.uploadDocument),
      exhaustMap(({ file, title }) =>
        this.documentsService.uploadDocument(file, title).pipe(
          map((event) =>
            event.type === 'progress'
              ? DocumentsActions.uploadProgress({ progress: event.progress })
              : DocumentsActions.uploadDocumentSuccess({ document: event.document }),
          ),
          catchError((error: unknown) =>
            of(
              DocumentsActions.uploadDocumentFailure({
                error: extractApiErrorMessage(error, 'Failed to upload document.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly deleteDocument$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DocumentsActions.deleteDocument),
      exhaustMap(({ id, redirectToList }) =>
        this.documentsService.deleteDocument(id).pipe(
          map(() => DocumentsActions.deleteDocumentSuccess({ id, redirectToList })),
          catchError((error: unknown) =>
            of(
              DocumentsActions.deleteDocumentFailure({
                error: extractApiErrorMessage(error, 'Failed to delete document.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly deleteDocumentSuccess$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(DocumentsActions.deleteDocumentSuccess),
        tap(({ redirectToList }) => {
          if (redirectToList) {
            void this.router.navigate(['/documents']);
          }
        }),
      ),
    { dispatch: false },
  );
}
