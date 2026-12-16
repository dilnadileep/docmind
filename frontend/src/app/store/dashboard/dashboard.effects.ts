import { Injectable, inject } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, map, of, switchMap } from 'rxjs';
import { extractApiErrorMessage } from '../../core/services/auth.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { DocumentsActions } from '../documents/documents.actions';
import { DashboardActions } from './dashboard.actions';

@Injectable()
export class DashboardEffects {
  private readonly actions$ = inject(Actions);
  private readonly dashboardService = inject(DashboardService);

  readonly loadSummary$ = createEffect(() =>
    this.actions$.pipe(
      ofType(DashboardActions.loadSummary, DocumentsActions.uploadDocumentSuccess),
      switchMap(() =>
        this.dashboardService.getSummary().pipe(
          map((summary) => DashboardActions.loadSummarySuccess({ summary })),
          catchError((error: unknown) =>
            of(
              DashboardActions.loadSummaryFailure({
                error: extractApiErrorMessage(error, 'Failed to load dashboard summary.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );
}
