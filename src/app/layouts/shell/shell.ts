import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AdminAuthService } from '../../core/auth.service';

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="shell">
      <aside class="sidebar">
        <div class="side-brand">
          <img src="/assets/logo-icon.png" alt="" />
          <div>
            <strong>Receipts.online</strong>
            <span>Admin console</span>
          </div>
        </div>

        <a class="nav-link" routerLink="/overview" routerLinkActive="active"><span class="nav-ico">▦</span> Overview</a>
        <a class="nav-link" routerLink="/analytics" routerLinkActive="active"><span class="nav-ico">📈</span> Analytics &amp; advice</a>
        <a class="nav-link" routerLink="/users" routerLinkActive="active"><span class="nav-ico">👥</span> Users</a>
        <a class="nav-link" routerLink="/invoices" routerLinkActive="active"><span class="nav-ico">🧾</span> Invoices</a>
        <a class="nav-link" routerLink="/billing" routerLinkActive="active"><span class="nav-ico">💼</span> Billing &amp; payouts</a>
        <a class="nav-link" routerLink="/payments" routerLinkActive="active"><span class="nav-ico">💳</span> Payments</a>
        <a class="nav-link" routerLink="/app-installs" routerLinkActive="active"><span class="nav-ico">📲</span> App installs</a>
        <a class="nav-link" routerLink="/audit" routerLinkActive="active"><span class="nav-ico">📝</span> Audit log</a>
        <a class="nav-link" routerLink="/system" routerLinkActive="active"><span class="nav-ico">🛠️</span> Webhooks &amp; jobs</a>
        <a class="nav-link" routerLink="/platform" routerLinkActive="active"><span class="nav-ico">⚙️</span> Platform</a>

        <div class="side-foot">
          <div>
            <div class="who">{{ admin()?.fullName }}</div>
            <div>{{ admin()?.email || admin()?.phone }}</div>
          </div>
          <button class="btn btn-sm" id="logout-btn" type="button" (click)="logout()">Log out</button>
        </div>
      </aside>

      <main class="main">
        <router-outlet />
      </main>
    </div>
  `,
})
export class AdminShellComponent {
  private auth = inject(AdminAuthService);
  readonly admin = this.auth.admin;

  logout(): void {
    this.auth.logout();
  }
}
