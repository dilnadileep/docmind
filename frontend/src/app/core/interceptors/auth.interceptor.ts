import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import {
  Observable,
  catchError,
  finalize,
  map,
  shareReplay,
  switchMap,
  throwError,
} from 'rxjs';
import { AuthActions } from '../../store/auth/auth.actions';
import { API_CONFIG } from '../config/api.config';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TokenStorageService } from '../services/token-storage.service';

const AUTH_EXCLUDED_PATHS: ReadonlyArray<string> = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
];

function isApiRequest(url: string): boolean {
  return url.startsWith(API_CONFIG.baseUrl);
}

function isAuthEndpoint(url: string): boolean {
  return AUTH_EXCLUDED_PATHS.some((path) => url.startsWith(`${API_CONFIG.baseUrl}${path}`));
}

function attachBearerToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({
    setHeaders: {
      Authorization: `Bearer ${token}`,
    },
  });
}

@Injectable({
  providedIn: 'root',
})
export class AuthRefreshCoordinator {
  private readonly authService = inject(AuthService);
  private readonly tokenStorage = inject(TokenStorageService);
  private readonly store = inject(Store);
  private readonly router = inject(Router);
  private readonly toastService = inject(ToastService);

  private refreshInFlight$: Observable<string> | null = null;

  refreshOrLogout(originalError: HttpErrorResponse): Observable<string> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    const refreshToken = this.tokenStorage.getRefreshToken();
    if (!refreshToken) {
      this.handleRefreshFailure();
      return throwError(() => originalError);
    }

    this.refreshInFlight$ = this.authService.refresh({ refresh_token: refreshToken }).pipe(
      map((tokens) => {
        this.tokenStorage.setTokens(tokens.access_token, tokens.refresh_token);
        this.store.dispatch(AuthActions.refreshTokenSuccess({ tokens }));
        return tokens.access_token;
      }),
      catchError((refreshError: unknown) => {
        this.handleRefreshFailure();
        return throwError(() => refreshError);
      }),
      finalize(() => {
        this.refreshInFlight$ = null;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    return this.refreshInFlight$;
  }

  private handleRefreshFailure(): void {
    this.tokenStorage.clearTokens();
    this.store.dispatch(AuthActions.sessionExpired());
    this.toastService.error('Your session has expired. Please log in again.');
    void this.router.navigate(['/login']);
  }
}

export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
): Observable<HttpEvent<unknown>> => {
  const tokenStorage = inject(TokenStorageService);
  const coordinator = inject(AuthRefreshCoordinator);

  if (!isApiRequest(req.url)) {
    return next(req);
  }

  const shouldAttachToken = !isAuthEndpoint(req.url);
  const accessToken = shouldAttachToken ? tokenStorage.getAccessToken() : null;
  const authReq = accessToken ? attachBearerToken(req, accessToken) : req;

  return next(authReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        shouldAttachToken
      ) {
        return coordinator
          .refreshOrLogout(error)
          .pipe(switchMap((newToken) => next(attachBearerToken(req, newToken))));
      }
      return throwError(() => error);
    }),
  );
};
