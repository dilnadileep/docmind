import { TokenResponse, User } from '../../core/models/auth.model';
import { AuthActions } from './auth.actions';
import { authReducer } from './auth.reducer';
import { initialAuthState } from './auth.state';

describe('authReducer', () => {
  const mockUser: User = {
    id: 'user-1',
    email: 'alice@example.com',
    full_name: 'Alice Example',
    is_active: true,
    created_at: '2026-12-14T10:00:00Z',
  };

  const mockTokens: TokenResponse = {
    access_token: 'access-123',
    refresh_token: 'refresh-456',
    token_type: 'bearer',
  };

  it('should return initial state on unknown action', () => {
    const state = authReducer(undefined, { type: 'Unknown' });
    expect(state).toEqual(initialAuthState);
  });

  it('should handle initAuthSuccess and mark initialized + authenticated', () => {
    const loadingState = authReducer(initialAuthState, AuthActions.initAuth());
    expect(loadingState.loading).toBeTrue();

    const state = authReducer(
      loadingState,
      AuthActions.initAuthSuccess({
        user: mockUser,
        accessToken: 'access-123',
        refreshToken: 'refresh-456',
      }),
    );

    expect(state.isInitialized).toBeTrue();
    expect(state.isAuthenticated).toBeTrue();
    expect(state.loading).toBeFalse();
    expect(state.user).toEqual(mockUser);
    expect(state.accessToken).toBe('access-123');
    expect(state.refreshToken).toBe('refresh-456');
  });

  it('should handle initAuthEmpty and initAuthFailure as initialized unauthenticated', () => {
    const emptyState = authReducer(initialAuthState, AuthActions.initAuthEmpty());
    expect(emptyState.isInitialized).toBeTrue();
    expect(emptyState.isAuthenticated).toBeFalse();

    const failedState = authReducer(initialAuthState, AuthActions.initAuthFailure());
    expect(failedState.isInitialized).toBeTrue();
    expect(failedState.isAuthenticated).toBeFalse();
    expect(failedState.error).toBeNull();
  });

  it('should handle register, registerSuccess, and registerFailure', () => {
    const loading = authReducer(
      initialAuthState,
      AuthActions.register({
        payload: { email: 'alice@example.com', password: 'Password123!', full_name: 'Alice' },
      }),
    );
    expect(loading.loading).toBeTrue();
    expect(loading.error).toBeNull();

    const success = authReducer(loading, AuthActions.registerSuccess({ user: mockUser }));
    expect(success.loading).toBeFalse();
    expect(success.isAuthenticated).toBeFalse();

    const failed = authReducer(
      loading,
      AuthActions.registerFailure({ error: 'A user with this email already exists' }),
    );
    expect(failed.loading).toBeFalse();
    expect(failed.error).toBe('A user with this email already exists');
  });

  it('should handle login, loginSuccess, loadCurrentUserSuccess, and loginFailure', () => {
    const loggingIn = authReducer(
      initialAuthState,
      AuthActions.login({ payload: { email: 'alice@example.com', password: 'Password123!' } }),
    );
    expect(loggingIn.loading).toBeTrue();

    const tokensSet = authReducer(
      loggingIn,
      AuthActions.loginSuccess({ tokens: mockTokens, returnUrl: '/dashboard' }),
    );
    expect(tokensSet.accessToken).toBe('access-123');
    expect(tokensSet.refreshToken).toBe('refresh-456');
    expect(tokensSet.isAuthenticated).toBeTrue();

    const loaded = authReducer(
      tokensSet,
      AuthActions.loadCurrentUserSuccess({ user: mockUser }),
    );
    expect(loaded.user).toEqual(mockUser);
    expect(loaded.loading).toBeFalse();

    const failed = authReducer(
      loggingIn,
      AuthActions.loginFailure({ error: 'Invalid email or password' }),
    );
    expect(failed.isAuthenticated).toBeFalse();
    expect(failed.accessToken).toBeNull();
    expect(failed.error).toBe('Invalid email or password');
  });

  it('should handle refreshTokenSuccess and refreshTokenFailure', () => {
    const authed = authReducer(
      initialAuthState,
      AuthActions.initAuthSuccess({
        user: mockUser,
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
      }),
    );

    const refreshed = authReducer(
      authed,
      AuthActions.refreshTokenSuccess({ tokens: mockTokens }),
    );
    expect(refreshed.accessToken).toBe('access-123');
    expect(refreshed.refreshToken).toBe('refresh-456');
    expect(refreshed.isAuthenticated).toBeTrue();

    const refreshFailed = authReducer(
      authed,
      AuthActions.refreshTokenFailure({ error: 'Refresh token expired' }),
    );
    expect(refreshFailed.isAuthenticated).toBeFalse();
    expect(refreshFailed.user).toBeNull();
    expect(refreshFailed.accessToken).toBeNull();
    expect(refreshFailed.error).toBe('Refresh token expired');
  });

  it('should clear auth state on logoutComplete and sessionExpired while preserving isInitialized', () => {
    const authed = authReducer(
      initialAuthState,
      AuthActions.initAuthSuccess({
        user: mockUser,
        accessToken: 'access-123',
        refreshToken: 'refresh-456',
      }),
    );

    const loggedOut = authReducer(authed, AuthActions.logoutComplete());
    expect(loggedOut.user).toBeNull();
    expect(loggedOut.accessToken).toBeNull();
    expect(loggedOut.isAuthenticated).toBeFalse();
    expect(loggedOut.isInitialized).toBeTrue();

    const expired = authReducer(authed, AuthActions.sessionExpired());
    expect(expired.user).toBeNull();
    expect(expired.isAuthenticated).toBeFalse();
    expect(expired.isInitialized).toBeTrue();
    expect(expired.error).toBe('Your session has expired. Please log in again.');
  });
});
