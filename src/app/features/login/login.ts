import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminAuthService } from '../../core/auth.service';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="login-wrap">
      <div class="login-card">
        <div class="login-brand">
          <img src="/assets/logo-icon.png" alt="" />
          <strong>Receipts.online</strong>
        </div>
        <h1>Admin sign in</h1>
        <p>Use your Receipts.online admin account email or phone number.</p>

        @if (error()) {
          <div class="error-box" role="alert">{{ error() }}</div>
        }

        <form (ngSubmit)="submit()" novalidate>
          <div class="field">
            <label for="login-id">Email or phone</label>
            <input
              id="login-id"
              class="input"
              name="identifier"
              type="text"
              autocomplete="username"
              placeholder="you@example.com or 08031234567"
              [ngModel]="identifier()"
              (ngModelChange)="identifier.set($event)"
              required
            />
          </div>
          <div class="field">
            <label for="login-pass">Password</label>
            <input
              id="login-pass"
              class="input"
              name="password"
              type="password"
              autocomplete="current-password"
              placeholder="Your password"
              [ngModel]="password()"
              (ngModelChange)="password.set($event)"
              required
            />
          </div>
          <button class="btn btn-primary btn-block" type="submit" [disabled]="busy()">
            {{ busy() ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>

        <p class="hint" style="margin-top: 14px">
          Admin access is limited to accounts listed in ADMIN_EMAILS / ADMIN_PHONES or promoted with
          <span class="mono">npm run make-admin</span>.
        </p>
      </div>
    </div>
  `,
})
export class AdminLoginPage implements OnInit {
  private auth = inject(AdminAuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly identifier = signal('');
  readonly password = signal('');
  readonly busy = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    if (this.auth.isLoggedIn()) {
      this.router.navigate(['/overview']);
      return;
    }
    const qp = this.route.snapshot.queryParamMap;
    if (qp.get('expired')) this.error.set('Your session has expired. Please log in again.');
    else if (qp.get('forbidden')) this.error.set('That account does not have admin access.');
  }

  submit(): void {
    if (this.busy()) return;
    const identifier = this.identifier().trim();
    const password = this.password();
    if (!identifier || !password) {
      this.error.set('Enter your email/phone and password.');
      return;
    }
    this.error.set('');
    this.busy.set(true);
    this.auth.login(identifier, password).subscribe({
      next: () => {
        this.busy.set(false);
        this.router.navigate(['/overview']);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(err instanceof Error ? err.message : 'Could not sign in.');
      },
    });
  }
}
