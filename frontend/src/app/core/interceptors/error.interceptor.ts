import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandlerFn,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { API_CONFIG } from '../config/api.config';
import { ToastService } from '../services/toast.service';

const INLINE_HANDLED_PATHS: ReadonlyArray<RegExp> = [
  /\/auth\/login$/,
  /\/auth\/register$/,
  /\/documents$/,
  /\/conversations\/[^/]+\/messages$/,
  /\/users\/me\/change-password$/,
  /\/users\/me$/,
];

function isInlineHandled(req: HttpRequest<unknown>): boolean {
  if (!req.url.startsWith(API_CONFIG.baseUrl)) {
    return false;
  }
  const path = req.url.slice(API_CONFIG.baseUrl.length).split('?')[0];
  if (path === '/documents' && req.method === 'POST') {
    return true;
  }
  if (path === '/users/me' && req.method === 'DELETE') {
    return true;
  }
  return INLINE_HANDLED_PATHS.some((pattern) => pattern.test(path));
}

export const errorInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
): Observable<HttpEvent<unknown>> => {
  const toastService = inject(ToastService);

  return next(req).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && !isInlineHandled(req)) {
        if (error.status === 0) {
          toastService.error('Network error. Please check your connection and try again.');
        } else if (error.status === 429) {
          toastService.error('Too many requests. Please wait a moment and try again.');
        } else if (error.status >= 500) {
          toastService.error('Server error. Please try again later.');
        }
      }
      return throwError(() => error);
    }),
  );
};
