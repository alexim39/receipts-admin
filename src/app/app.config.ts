import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withHashLocation, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { adminAuthInterceptor } from './core/auth.interceptor';
import { AdminAuthService } from './core/auth.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Hash routing keeps deep links working when the backend serves the built app statically at /admin.
    provideRouter(routes, withHashLocation(), withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    provideHttpClient(withInterceptors([adminAuthInterceptor])),
    // Restore a stored admin session before the first guarded route resolves.
    provideAppInitializer(() => {
      const auth = inject(AdminAuthService);
      if (auth.accessToken || auth.refreshToken) {
        auth.restore().subscribe({ error: () => {} });
      }
    }),
  ],
};
