import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AdminAuthService } from './auth.service';

/**
 * Admin HTTP pipeline:
 *  - attaches the Bearer access token to backend API calls
 *  - on 401 (expired access token) silently refreshes once and retries the request
 *  - when refresh fails (or a non-admin account is refused) clears the session and returns to /login
 */
export const adminAuthInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AdminAuthService);

  if (!req.url.startsWith('/api/')) return next(req);

  const isAuthCall = req.url.includes('/auth/login') || req.url.includes('/auth/refresh') || req.url.includes('/auth/logout');
  const isAdminMe = req.url.endsWith('/admin/me');
  const token = auth.accessToken;
  const authedReq = token && !isAuthCall ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(authedReq).pipe(
    catchError((err: unknown) => {
      if (!(err instanceof HttpErrorResponse) || isAuthCall) return throwError(() => err);

      if (err.status === 401) {
        return auth.refreshTokens().pipe(
          switchMap((tokens) => next(req.clone({ setHeaders: { Authorization: `Bearer ${tokens.accessToken}` } }))),
          catchError((refreshErr: unknown) => {
            auth.expire();
            return throwError(() => refreshErr);
          })
        );
      }

      // Non-admin accounts must not stay signed in to the admin console.
      if (err.status === 403 && !isAdminMe) {
        auth.clear();
        auth.expire();
      }
      return throwError(() => err);
    })
  );
};
