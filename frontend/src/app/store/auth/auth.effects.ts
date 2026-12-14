import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { catchError, exhaustMap, map, of, switchMap, tap } from 'rxjs';
import { AuthService, extractApiErrorMessage } from '../../core/services/auth.service';
import { TokenStorageService } from '../../core/services/token-storage.service';
import { AuthActions } from './auth.actions';

function sanitizeReturnUrl(returnUrl: string | null | undefined): string {
  if (!returnUrl || !returnUrl.startsWith('/') || returnUrl.startsWith('//')) {
    return '/dashboard';
  }
  if (returnUrl === '/login' || returnUrl === '/register') {
    return '/dashboard';
  }
  return returnUrl;
}

@Injectable()
export class AuthEffects {
  private readonly actions$ = inject(Actions);
  private readonly authService = inject(AuthService);
  private readonly tokenStorage = inject(TokenStorageService);
  private readonly router = inject(Router);

  readonly initAuth$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.initAuth),
      switchMap(() => {
        const accessToken = this.tokenStorage.getAccessToken();
        const refreshToken = this.tokenStorage.getRefreshToken();

        if (!accessToken && !refreshToken) {
          return of(AuthActions.initAuthEmpty());
        }

        const session$ = accessToken
          ? this.authService.getCurrentUser()
          : this.authService.refresh({ refresh_token: refreshToken as string }).pipe(
              tap((tokens) =>
                this.tokenStorage.setTokens(tokens.access_token, tokens.refresh_token),
              ),
              switchMap(() => this.authService.getCurrentUser()),
            );

        return session$.pipe(
          map((user) => {
            const latestAccess = this.tokenStorage.getAccessToken();
            const latestRefresh = this.tokenStorage.getRefreshToken();
            if (!latestAccess || !latestRefresh) {
              this.tokenStorage.clearTokens();
              return AuthActions.initAuthFailure();
            }
            return AuthActions.initAuthSuccess({
              user,
              accessToken: latestAccess,
              refreshToken: latestRefresh,
            });
          }),
          catchError(() => {
            this.tokenStorage.clearTokens();
            return of(AuthActions.initAuthFailure());
          }),
        );
      }),
    ),
  );

  readonly register$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.register),
      exhaustMap(({ payload }) =>
        this.authService.register(payload).pipe(
          map((user) => AuthActions.registerSuccess({ user })),
          catchError((error: unknown) =>
            of(
              AuthActions.registerFailure({
                error: extractApiErrorMessage(error, 'Registration failed. Please try again.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly registerSuccess$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.registerSuccess),
        tap(() => {
          void this.router.navigate(['/login'], { queryParams: { registered: '1' } });
        }),
      ),
    { dispatch: false },
  );

  readonly login$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.login),
      exhaustMap(({ payload, returnUrl }) =>
        this.authService.login(payload).pipe(
          tap((tokens) =>
            this.tokenStorage.setTokens(tokens.access_token, tokens.refresh_token),
          ),
          map((tokens) => AuthActions.loginSuccess({ tokens, returnUrl })),
          catchError((error: unknown) =>
            of(
              AuthActions.loginFailure({
                error: extractApiErrorMessage(error, 'Invalid email or password.'),
              }),
            ),
          ),
        ),
      ),
    ),
  );

  readonly loginSuccess$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.loginSuccess),
      map(({ returnUrl }) => AuthActions.loadCurrentUser({ returnUrl })),
    ),
  );

  readonly loadCurrentUser$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.loadCurrentUser),
      switchMap(({ returnUrl }) =>
        this.authService.getCurrentUser().pipe(
          map((user) => AuthActions.loadCurrentUserSuccess({ user, returnUrl })),
          catchError((error: unknown) => {
            this.tokenStorage.clearTokens();
            return of(
              AuthActions.loadCurrentUserFailure({
                error: extractApiErrorMessage(error, 'Failed to load user profile.'),
              }),
            );
          }),
        ),
      ),
    ),
  );

  readonly loadCurrentUserSuccess$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.loadCurrentUserSuccess),
        tap(({ returnUrl }) => {
          if (returnUrl !== undefined) {
            void this.router.navigateByUrl(sanitizeReturnUrl(returnUrl));
          }
        }),
      ),
    { dispatch: false },
  );

  readonly refreshToken$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.refreshToken),
      exhaustMap(() => {
        const refreshToken = this.tokenStorage.getRefreshToken();
        if (!refreshToken) {
          this.tokenStorage.clearTokens();
          return of(AuthActions.refreshTokenFailure({ error: 'No refresh token available.' }));
        }
        return this.authService.refresh({ refresh_token: refreshToken }).pipe(
          tap((tokens) =>
            this.tokenStorage.setTokens(tokens.access_token, tokens.refresh_token),
          ),
          map((tokens) => AuthActions.refreshTokenSuccess({ tokens })),
          catchError((error: unknown) => {
            this.tokenStorage.clearTokens();
            return of(
              AuthActions.refreshTokenFailure({
                error: extractApiErrorMessage(error, 'Session expired. Please log in again.'),
              }),
            );
          }),
        );
      }),
    ),
  );

  readonly refreshTokenFailure$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.refreshTokenFailure, AuthActions.sessionExpired),
        tap(() => {
          this.tokenStorage.clearTokens();
          void this.router.navigate(['/login']);
        }),
      ),
    { dispatch: false },
  );

  readonly logout$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.logout),
      exhaustMap(() => {
        const refreshToken = this.tokenStorage.getRefreshToken();
        const request$ = refreshToken
          ? this.authService.logout({ refresh_token: refreshToken }).pipe(catchError(() => of(null)))
          : of(null);

        return request$.pipe(
          tap(() => this.tokenStorage.clearTokens()),
          map(() => AuthActions.logoutComplete()),
        );
      }),
    ),
  );

  readonly logoutComplete$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.logoutComplete),
        tap(() => {
          void this.router.navigate(['/login']);
        }),
      ),
    { dispatch: false },
  );
}
