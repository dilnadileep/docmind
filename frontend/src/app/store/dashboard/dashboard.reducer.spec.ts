import { DashboardSummary } from '../../core/models/dashboard.model';
import { DashboardActions } from './dashboard.actions';
import { dashboardReducer } from './dashboard.reducer';
import { initialDashboardState } from './dashboard.state';

describe('dashboardReducer', () => {
  const sampleSummary: DashboardSummary = {
    total_documents: 4,
    ready_documents: 2,
    processing_documents: 1,
    failed_documents: 1,
    total_conversations: 3,
    total_questions: 7,
    last_upload_at: '2026-12-15T10:00:00Z',
    recent_documents: [],
    recent_conversations: [],
  };

  it('should return initial state on unknown action', () => {
    expect(dashboardReducer(undefined, { type: 'Unknown' })).toEqual(initialDashboardState);
  });

  it('should handle loadSummary, loadSummarySuccess, and loadSummaryFailure', () => {
    const loading = dashboardReducer(initialDashboardState, DashboardActions.loadSummary());
    expect(loading.loading).toBeTrue();
    expect(loading.error).toBeNull();

    const loaded = dashboardReducer(
      loading,
      DashboardActions.loadSummarySuccess({ summary: sampleSummary }),
    );
    expect(loaded.loading).toBeFalse();
    expect(loaded.summary).toEqual(sampleSummary);

    const failed = dashboardReducer(
      loading,
      DashboardActions.loadSummaryFailure({ error: 'Server unavailable' }),
    );
    expect(failed.loading).toBeFalse();
    expect(failed.error).toBe('Server unavailable');
  });
});
