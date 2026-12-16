import { createFeature, createReducer, on } from '@ngrx/store';
import { DashboardActions } from './dashboard.actions';
import { DashboardState, initialDashboardState } from './dashboard.state';

export const DASHBOARD_FEATURE_KEY = 'dashboard';

export const dashboardReducer = createReducer(
  initialDashboardState,

  on(DashboardActions.loadSummary, (state): DashboardState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(DashboardActions.loadSummarySuccess, (state, { summary }): DashboardState => ({
    ...state,
    summary,
    loading: false,
    error: null,
  })),
  on(DashboardActions.loadSummaryFailure, (state, { error }): DashboardState => ({
    ...state,
    loading: false,
    error,
  })),
);

export const dashboardFeature = createFeature({
  name: DASHBOARD_FEATURE_KEY,
  reducer: dashboardReducer,
});
