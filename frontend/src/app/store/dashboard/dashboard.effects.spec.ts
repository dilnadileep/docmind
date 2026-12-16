import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { Observable, Subject, of, throwError } from 'rxjs';
import { DashboardSummary } from '../../core/models/dashboard.model';
import { DashboardService } from '../../core/services/dashboard.service';
import { DashboardActions } from './dashboard.actions';
import { DashboardEffects } from './dashboard.effects';

describe('DashboardEffects', () => {
  let effects: DashboardEffects;
  let actions$: Subject<Action>;
  let dashboardServiceSpy: jasmine.SpyObj<DashboardService>;

  const sampleSummary: DashboardSummary = {
    total_documents: 2,
    ready_documents: 2,
    processing_documents: 0,
    failed_documents: 0,
    total_conversations: 1,
    total_questions: 3,
    last_upload_at: '2026-12-15T10:00:00Z',
    recent_documents: [],
    recent_conversations: [],
  };

  beforeEach(() => {
    actions$ = new Subject<Action>();
    dashboardServiceSpy = jasmine.createSpyObj<DashboardService>('DashboardService', [
      'getSummary',
    ]);

    TestBed.configureTestingModule({
      providers: [
        provideMockActions((): Observable<Action> => actions$.asObservable()),
        { provide: DashboardService, useValue: dashboardServiceSpy },
        DashboardEffects,
      ],
    });

    effects = TestBed.inject(DashboardEffects);
  });

  it('should emit loadSummarySuccess when getSummary succeeds', () => {
    dashboardServiceSpy.getSummary.and.returnValue(of(sampleSummary));
    const emitted: Action[] = [];
    const sub = effects.loadSummary$.subscribe((action) => emitted.push(action));

    actions$.next(DashboardActions.loadSummary());

    expect(emitted).toEqual([
      DashboardActions.loadSummarySuccess({ summary: sampleSummary }),
    ]);
    sub.unsubscribe();
  });

  it('should emit loadSummaryFailure when getSummary fails', () => {
    dashboardServiceSpy.getSummary.and.returnValue(throwError(() => new Error('Boom')));
    const emitted: Action[] = [];
    const sub = effects.loadSummary$.subscribe((action) => emitted.push(action));

    actions$.next(DashboardActions.loadSummary());

    expect(emitted).toEqual([
      DashboardActions.loadSummaryFailure({ error: 'Failed to load dashboard summary.' }),
    ]);
    sub.unsubscribe();
  });
});
