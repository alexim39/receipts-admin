import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { apiErrorMessage, formatDate, formatMoney } from '../../core/format.utils';
import { AuditRow, MoneyAuditRow, TeamAuditRow } from '../../core/models';

type AuditTab = 'admin' | 'money' | 'team';

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Audit log</h1>
        <p class="sub">Manual admin actions, the money audit trail and Team &amp; locations activity (who, when, what changed).</p>
      </div>
    </div>

    <div class="pill-tabs">
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'admin'" (click)="switchTab('admin')">Admin actions</button>
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'money'" (click)="switchTab('money')">Money audit</button>
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'team'" (click)="switchTab('team')">Team activity</button>
    </div>

    @if (error()) {
      <div class="card">
        <div class="error-box" role="alert">{{ error() }}</div>
        <button class="btn" type="button" (click)="load(page())">Retry</button>
      </div>
    }

    @if (tab() === 'admin') {
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="5" class="empty">Loading audit log…</td></tr>
              } @else {
                @for (a of items(); track a.id) {
                  <tr>
                    <td class="num">{{ date(a.createdAt) }}</td>
                    <td>
                      {{ a.adminName || '—' }}
                      <div class="muted small">{{ a.adminPhone || '' }}</div>
                    </td>
                    <td class="mono">{{ a.action }}</td>
                    <td class="mono">{{ a.targetType }}<div class="muted small">{{ a.targetId }}</div></td>
                    <td class="small"><span class="mono">{{ json(a.meta) }}</span></td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="empty">No admin actions recorded yet.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    } @else if (tab() === 'money') {
      <div class="card">
        <form class="toolbar" (ngSubmit)="applyActionFilter()">
          <input
            class="input"
            name="action"
            placeholder="Filter by action (e.g. payment.record)"
            [ngModel]="actionFilter()"
            (ngModelChange)="actionFilter.set($event)"
          />
          <button class="btn btn-primary" type="submit">Filter</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Invoice / record</th>
                <th class="num">Amount</th>
                <th>Before → After</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="7" class="empty">Loading money audit…</td></tr>
              } @else {
                @for (m of moneyItems(); track m.id) {
                  <tr>
                    <td class="num">{{ date(m.createdAt) }}</td>
                    <td>
                      {{ m.actorName || m.actorType }}
                      <div class="muted small">{{ m.actorType }}<span class="mono"> · {{ m.actorId || '—' }}</span></div>
                    </td>
                    <td class="mono">{{ m.action }}</td>
                    <td>
                      <span class="mono">{{ m.invoiceNumber || m.entityType }}</span>
                      <div class="muted small mono">{{ m.invoiceId || m.entityId }}</div>
                    </td>
                    <td class="num">{{ m.amountMinor !== null ? money(m.amountMinor, m.currencyCode) : '—' }}</td>
                    <td class="small mono">{{ beforeAfter(m) }}</td>
                    <td class="small">
                      <span class="mono">{{ json(m.meta) }}</span>
                      @if (m.requestId) {
                        <div class="muted small mono">req {{ m.requestId }}</div>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="7" class="empty">No money actions recorded yet.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    } @else {
      <div class="card">
        <form class="toolbar" (ngSubmit)="applyActionFilter()">
          <input
            class="input"
            name="teamAction"
            placeholder="Filter by action (e.g. team.staff.create)"
            aria-label="Filter team activity by action"
            [ngModel]="actionFilter()"
            (ngModelChange)="actionFilter.set($event)"
          />
          <button class="btn btn-primary" type="submit">Filter</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Owner</th>
                <th>Action</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="5" class="empty">Loading team activity…</td></tr>
              } @else {
                @for (t of teamItems(); track t.id) {
                  <tr>
                    <td class="num">{{ date(t.createdAt) }}</td>
                    <td>
                      @if (t.ownerUserId) {
                        <a [routerLink]="['/users', t.ownerUserId]">{{ t.actorName || 'Owner' }}</a>
                      } @else {
                        {{ t.actorName || '—' }}
                      }
                      <div class="muted small">{{ t.actorPhone || t.actorType }}</div>
                    </td>
                    <td class="mono">{{ t.action }}</td>
                    <td class="mono">{{ t.entityType }}<div class="muted small">{{ t.entityId || '—' }}</div></td>
                    <td class="small">
                      <span class="mono">{{ teamDetail(t) }}</span>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="5" class="empty">No team activity recorded yet.</td></tr>
                }
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <div class="card">
      <div class="pager">
        <span class="pager-info">Page {{ page() }} of {{ totalPages() }} · {{ total() }} entries</span>
        <div>
          <button class="btn btn-sm" type="button" [disabled]="page() <= 1 || loading()" (click)="goTo(page() - 1)">← Previous</button>
          <button class="btn btn-sm" type="button" [disabled]="page() >= totalPages() || loading()" (click)="goTo(page() + 1)">Next →</button>
        </div>
      </div>
    </div>
  `,
})
export class AdminAuditPage implements OnInit {
  private api = inject(AdminApiService);

  readonly tab = signal<AuditTab>('admin');
  readonly items = signal<AuditRow[]>([]);
  readonly moneyItems = signal<MoneyAuditRow[]>([]);
  readonly teamItems = signal<TeamAuditRow[]>([]);
  readonly actionFilter = signal('');
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly loading = signal(true);
  readonly error = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  switchTab(tab: AuditTab): void {
    if (this.tab() === tab) return;
    this.tab.set(tab);
    this.actionFilter.set('');
    this.load(1);
  }

  applyActionFilter(): void {
    this.load(1);
  }

  load(page = 1): void {
    this.loading.set(true);
    this.error.set('');
    if (this.tab() === 'admin') {
      this.api.audit(page, 50).subscribe({
        next: (res) => {
          this.items.set(res.items);
          this.total.set(res.total);
          this.page.set(res.page);
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not load the audit log.'));
          this.loading.set(false);
        },
      });
      return;
    }
    if (this.tab() === 'money') {
      this.api.moneyAudit({ page, limit: 50, action: this.actionFilter().trim() || undefined }).subscribe({
        next: (res) => {
          this.moneyItems.set(res.items);
          this.total.set(res.total);
          this.page.set(res.page);
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not load the money audit trail.'));
          this.loading.set(false);
        },
      });
      return;
    }
    this.api.teamAudit({ page, limit: 50, action: this.actionFilter().trim() || undefined }).subscribe({
      next: (res) => {
        this.teamItems.set(res.items);
        this.total.set(res.total);
        this.page.set(res.page);
        this.totalPages.set(res.totalPages);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load team activity.'));
        this.loading.set(false);
      },
    });
  }

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || this.loading()) return;
    this.load(page);
  }

  date(value: string | null | undefined): string {
    return formatDate(value, true);
  }

  money(minor: number, currency: string): string {
    return formatMoney(minor, currency);
  }

  json(value: unknown): string {
    try {
      return JSON.stringify(value || {}).slice(0, 220);
    } catch {
      return '';
    }
  }

  /** Compact summary of a team audit entry: the resulting state (or prior state for deletions). */
  teamDetail(row: TeamAuditRow): string {
    return this.json(row.after || row.before || row.meta);
  }

  beforeAfter(row: MoneyAuditRow): string {
    const pick = (v: Record<string, unknown> | null, keys: string[]) => {
      if (!v) return '';
      return keys
        .filter((k) => v[k] !== undefined && v[k] !== null)
        .map((k) => `${k.replace('Minor', '')}=${v[k]}`)
        .join(' ');
    };
    const before = pick(row.before, ['amountPaidMinor', 'balanceDueMinor', 'status', 'isDeleted', 'plan', 'planPeriod']);
    const after = pick(row.after, ['amountPaidMinor', 'balanceDueMinor', 'status', 'isDeleted', 'plan', 'planPeriod']);
    if (!before && !after) {
      try {
        return `${JSON.stringify(row.before || null).slice(0, 80)} → ${JSON.stringify(row.after || null).slice(0, 80)}`;
      } catch {
        return '';
      }
    }
    return `${before || '—'} → ${after || '—'}`;
  }
}
