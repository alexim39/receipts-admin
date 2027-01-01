import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import {
  acquisitionBadgeClass,
  acquisitionLabel,
  apiErrorMessage,
  formatDate,
  formatMoney,
  planBadgeClass,
  planLabel,
} from '../../core/format.utils';
import { AcquisitionInfo, AdminUser } from '../../core/models';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Users</h1>
        <p class="sub">{{ total() }} owner account{{ total() === 1 ? '' : 's' }} on Receipts.online · staff logins appear under their owner’s Team &amp; locations.</p>
      </div>
    </div>

    <div class="card">
      <form class="toolbar" (ngSubmit)="applyFilter()">
        <input
          class="input"
          name="q"
          type="search"
          placeholder="Search name, phone, email…"
          aria-label="Search users"
          [ngModel]="searchInput()"
          (ngModelChange)="searchInput.set($event)"
        />
        <select class="select" name="plan" aria-label="Filter by plan" [ngModel]="planInput()" (ngModelChange)="planInput.set($event)">
          <option value="">All plans</option>
          <option value="trial">Active trial</option>
          <option value="free">Free</option>
          <option value="starter">Starter</option>
          <option value="pro">Pro</option>
          <option value="business">Business</option>
          <option value="trial-used">Trial used</option>
        </select>
        <select class="select" name="team" aria-label="Filter by team usage" [ngModel]="teamInput()" (ngModelChange)="teamInput.set($event)">
          <option value="">All team usage</option>
          <option value="using">Using team</option>
          <option value="staff">Has staff</option>
          <option value="locations">Has locations</option>
          <option value="none">No team setup</option>
        </select>
        <select class="select" name="status" aria-label="Filter by account status" [ngModel]="statusInput()" (ngModelChange)="statusInput.set($event)">
          <option value="">All account statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="deleted">Deleted</option>
        </select>
        <button class="btn btn-primary" type="submit">Search</button>
      </form>

      @if (error()) {
        <div class="error-box" role="alert">{{ error() }} <button class="btn btn-sm" type="button" (click)="load(page())">Retry</button></div>
      }

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Plan</th>
              <th>Business</th>
              <th>Team</th>
              <th>Came from</th>
              <th class="num">Invoices</th>
              <th class="num">Billed</th>
              <th class="num">Joined</th>
            </tr>
          </thead>
          <tbody>
            @if (loading()) {
              <tr><td colspan="8" class="empty">Loading users…</td></tr>
            } @else {
              @for (u of items(); track u.id) {
                <tr>
                  <td>
                    <a [routerLink]="['/users', u.id]">{{ u.fullName }}</a>
                    @if (u.accountStatus === 'suspended') { <span class="badge badge-amber">suspended</span> }
                    @if (u.deletedAt) { <span class="badge badge-red">deleted</span> }
                    @if (u.hasOverrides) { <span class="badge badge-purple">overrides</span> }
                    <div class="muted small">
                      {{ u.phone }}
                      @if (u.email) { · {{ u.email }} }
                      @if (u.email && !u.emailVerified) {
                        <span title="Email not verified">· unverified</span>
                      }
                    </div>
                  </td>
                  <td>
                    @if (u.isTrial) {
                      <span class="badge badge-amber">Pro trial · ends {{ date(u.trialEndsAt) }}</span>
                    } @else {
                      <span [class]="planClass(u.effectivePlan)">{{ planText(u.effectivePlan) }}</span>
                    }
                    @if (u.isPaid && u.planRenewsAt) {
                      <div class="muted small">renews {{ date(u.planRenewsAt) }}</div>
                    }
                    @if (u.trialUsedAt && !u.isTrial) {
                      <div class="muted small">trial used</div>
                    }
                  </td>
                  <td>{{ u.businessName || '—' }}</td>
                  <td>
                    @if (u.staffCount || u.locationCount) {
                      <span class="badge badge-green">
                        {{ u.staffCount || 0 }} staff · {{ u.locationCount || 0 }} location{{ u.locationCount === 1 ? '' : 's' }}
                      </span>
                      @if ((u.staffCount || 0) > 0) {
                        <div class="muted small">{{ u.activeStaffCount || 0 }} active staff</div>
                      }
                      @if (!u.teamAccess) {
                        <div class="muted small">team access lapsed</div>
                      }
                    } @else if (u.teamAccess) {
                      <span class="muted small">Team available</span>
                    } @else {
                      <span class="muted">—</span>
                    }
                  </td>
                  <td>
                    <span [class]="acqClass(u.acquisition)" [title]="acqLabel(u.acquisition)">{{ acqLabel(u.acquisition) }}</span>
                  </td>
                  <td class="num">{{ u.invoiceCount ?? 0 }}</td>
                  <td class="num">{{ money(u.billedMinor) }}</td>
                  <td class="num">{{ date(u.createdAt) }}</td>
                </tr>
              } @empty {
                <tr><td colspan="8" class="empty">No users match this search.</td></tr>
              }
            }
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span class="pager-info">Page {{ page() }} of {{ totalPages() }} · {{ total() }} users</span>
        <div>
          <button class="btn btn-sm" type="button" [disabled]="page() <= 1 || loading()" (click)="goTo(page() - 1)">← Previous</button>
          <button class="btn btn-sm" type="button" [disabled]="page() >= totalPages() || loading()" (click)="goTo(page() + 1)">Next →</button>
        </div>
      </div>
    </div>
  `,
})
export class AdminUsersPage implements OnInit {
  private api = inject(AdminApiService);

  readonly items = signal<AdminUser[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly loading = signal(true);
  readonly error = signal('');

  /** Applied filters (used for requests). */
  readonly q = signal('');
  readonly plan = signal('');
  readonly team = signal('');
  readonly status = signal('');
  /** Inputs bound to the form. */
  readonly searchInput = signal('');
  readonly planInput = signal('');
  readonly teamInput = signal('');
  readonly statusInput = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  load(page = 1): void {
    this.loading.set(true);
    this.error.set('');
    this.api.users({ q: this.q(), plan: this.plan(), team: this.team(), status: this.status(), page, limit: 20 }).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.total.set(res.total);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load users.'));
        this.loading.set(false);
      },
    });
  }

  applyFilter(): void {
    this.q.set(this.searchInput().trim());
    this.plan.set(this.planInput());
    this.team.set(this.teamInput());
    this.status.set(this.statusInput());
    this.load(1);
  }

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || this.loading()) return;
    this.load(page);
  }

  date(value: string | null | undefined): string {
    return formatDate(value);
  }

  money(minor: number | null | undefined): string {
    return formatMoney(minor);
  }

  planClass(plan: string | undefined): string {
    return planBadgeClass(plan);
  }

  planText(plan: string | undefined): string {
    return planLabel(plan);
  }

  acqLabel(acq: AcquisitionInfo | null | undefined): string {
    return acquisitionLabel(acq);
  }

  acqClass(acq: AcquisitionInfo | null | undefined): string {
    return acquisitionBadgeClass(acq);
  }
}
