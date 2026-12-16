import { createFeature, createReducer, on } from '@ngrx/store';
import { AuthActions } from './auth.actions';
import { AuthState, initialAuthState } from './auth.state';

export const AUTH_FEATURE_KEY = 'auth';

export const authReducer = createReducer(
  initialAuthState,

  on(AuthActions.initAuth, (state): AuthState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(AuthActions.initAuthSuccess, (state, { user, accessToken, refreshToken }): AuthState => ({
    ...state,
    user,
    accessToken,
    refreshToken,
    isAuthenticated: true,
    isInitialized: true,
    loading: false,
    error: null,
  })),
  on(AuthActions.initAuthEmpty, (state): AuthState => ({
    ...state,
    user: null,
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,
    isInitialized: true,
    loading: false,
    error: null,
  })),
  on(AuthActions.initAuthFailure, (state): AuthState => ({
    ...state,
    user: null,
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,
    isInitialized: true,
    loading: false,
    error: null,
  })),

  on(AuthActions.register, (state): AuthState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(AuthActions.registerSuccess, (state): AuthState => ({
    ...state,
    loading: false,
    error: null,
  })),
  on(AuthActions.registerFailure, (state, { error }): AuthState => ({
    ...state,
    loading: false,
    error,
  })),

  on(AuthActions.login, (state): AuthState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(AuthActions.loginSuccess, (state, { tokens }): AuthState => ({
    ...state,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    isAuthenticated: true,
    loading: true,
    error: null,
  })),
  on(AuthActions.loginFailure, (state, { error }): AuthState => ({
    ...state,
    user: null,
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,
    loading: false,
    error,
  })),

  on(AuthActions.loadCurrentUser, (state): AuthState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(AuthActions.loadCurrentUserSuccess, (state, { user }): AuthState => ({
    ...state,
    user,
    isAuthenticated: true,
    loading: false,
    error: null,
  })),
  on(AuthActions.loadCurrentUserFailure, (state, { error }): AuthState => ({
    ...state,
    user: null,
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,
    loading: false,
    error,
  })),

  on(AuthActions.updateProfileSuccess, (state, { user }): AuthState => ({
    ...state,
    user,
  })),

  on(AuthActions.refreshToken, (state): AuthState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(AuthActions.refreshTokenSuccess, (state, { tokens }): AuthState => ({
    ...state,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    isAuthenticated: true,
    loading: false,
    error: null,
  })),
  on(AuthActions.refreshTokenFailure, (state, { error }): AuthState => ({
    ...state,
    user: null,
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,
    loading: false,
    error,
  })),

  on(AuthActions.logout, (state): AuthState => ({
    ...state,
    loading: true,
    error: null,
  })),
  on(AuthActions.logoutComplete, (state): AuthState => ({
    ...initialAuthState,
    isInitialized: state.isInitialized,
  })),
  on(AuthActions.sessionExpired, (state): AuthState => ({
    ...initialAuthState,
    isInitialized: state.isInitialized,
    error: 'Your session has expired. Please log in again.',
  })),

  on(AuthActions.clearError, (state): AuthState => ({
    ...state,
    error: null,
  })),
);

export const authFeature = createFeature({
  name: AUTH_FEATURE_KEY,
  reducer: authReducer,
});
