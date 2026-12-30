import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, throwError, tap } from 'rxjs';
import { AdminApiService } from './api.service';
import { AdminTokens, AdminUser } from './models';
import { apiErrorMessage } from './format.utils';

const TOKEN_KEY = 'ro_admin_tokens';

@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private api = inject(AdminApiService);
  private router = inject(Router);

  private _admin = signal<AdminUser | null>(null);
  private _ready = signal(false);
  readonly admin = this._admin.asReadonly();
  readonly ready = this._ready.asReadonly();
  readonly isLoggedIn = computed(() => !!this._admin());

  private refreshInFlight$: Observable<AdminTokens> | null = null;
  private restoreInFlight$: Observable<AdminUser> | null = null;

  get tokens(): AdminTokens | null {
    try {
      const raw = localStorage.getItem(TOKEN_KEY);
      return raw ? (JSON.parse(raw) as AdminTokens) : null;
    } catch {
      return null;
    }
  }

  get accessToken(): string | null {
    return this.tokens?.accessToken || null;
  }

  get refreshToken(): string | null {
    return this.tokens?.refreshToken || null;
  }

  private saveTokens(tokens: AdminTokens): void {
    try {
      localStorage.setItem(TOKEN_KEY, JSON.stringify({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }));
    } catch {
      /* storage unavailable */
    }
  }

  clear(): void {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
    this._admin.set(null);
    this._ready.set(true);
  }

  /**
   * Sign in with the regular Receipts.online account, then confirm admin access via /admin/me.
   * Tokens are kept only when the backend confirms the account is an admin.
   */
  login(identifier: string, password: string): Observable<AdminUser> {
    return this.api.login(identifier, password).pipe(
      map((res) => ({ accessToken: res.accessToken, refreshToken: res.refreshToken })),
      tap((tokens) => this.saveTokens(tokens)),
      // Interceptor adds the new token automatically; /admin/me returns 403 for non-admin accounts.
      switchMap(() => this.api.me()),
      map((me) => {
        this._admin.set(me.user);
        this._ready.set(true);
        return me.user;
      }),
      catchError((err: unknown) => {
        this.clear();
        if (err instanceof HttpErrorResponse) {
          if (err.status === 403) {
            return throwError(
              () => new Error('This account does not have admin access. Ask the owner to add it to ADMIN_EMAILS / ADMIN_PHONES or run npm run make-admin.')
            );
          }
          if (err.status === 401) {
            return throwError(() => new Error(apiErrorMessage(err, 'That email/phone or password is not correct.')));
          }
        }
        return throwError(() => new Error(apiErrorMessage(err, 'Could not sign in. Please try again.')));
      })
    );
  }

  /** Restore a stored admin session (single-flight). */
  restore(): Observable<AdminUser> {
    const current = this._admin();
    if (current) return of(current);
    if (!this.accessToken && !this.refreshToken) {
      this._ready.set(true);
      return throwError(() => new Error('No session'));
    }
    if (!this.restoreInFlight$) {
      this.restoreInFlight$ = this.api.me().pipe(
        map((me) => {
          this._admin.set(me.user);
          this._ready.set(true);
          return me.user;
        }),
        catchError(() => {
          this.clear();
          return throwError(() => new Error('Session expired'));
        }),
        finalize(() => {
          this.restoreInFlight$ = null;
        }),
        shareReplay(1)
      );
    }
    return this.restoreInFlight$;
  }

  /** Single-flight refresh shared by the interceptor. */
  refreshTokens(): Observable<AdminTokens> {
    const refreshToken = this.refreshToken;
    if (!refreshToken) return throwError(() => new Error('No session'));
    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = this.api.refresh(refreshToken).pipe(
        tap((tokens) => this.saveTokens(tokens)),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1)
      );
    }
    return this.refreshInFlight$;
  }

  /** Sign out: best-effort revoke on the backend, clear local session, go to login. */
  logout(): void {
    const refreshToken = this.refreshToken;
    if (refreshToken) {
      this.api.logout(refreshToken).subscribe({ error: () => {} });
    }
    this.clear();
    this.router.navigate(['/login']);
  }

  /** Called by the interceptor when the session can no longer be refreshed. */
  expire(): void {
    this.clear();
    if (this.router.url.split('?')[0] !== '/login') {
      this.router.navigate(['/login'], { queryParams: { expired: '1' } });
    }
  }
}
