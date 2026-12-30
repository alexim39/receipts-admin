import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AdminAuthService } from './auth.service';

/** Only signed-in admin accounts may open the console; others are sent to /login. */
export const adminGuard: CanActivateFn = () => {
  const auth = inject(AdminAuthService);
  const router = inject(Router);

  if (auth.admin()) return true;
  if (!auth.accessToken && !auth.refreshToken) return router.parseUrl('/login');

  return auth.restore().pipe(
    map(() => true),
    catchError(() => of(router.parseUrl('/login')))
  );
};
