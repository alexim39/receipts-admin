import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import { apiErrorMessage, formatDate, formatMoney } from '../../core/format.utils';
import { AdminAuditExplorerRow, AuditRow, MoneyAuditRow, TeamAuditRow } from '../../core/models';

type AuditTab = 'admin' | 'money' | 'team' | 'explorer';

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
      <button type="button" class="btn btn-sm" [class.active]="tab() === 'explorer'" (click)="switchTab('explorer')">Activity explorer</button>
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
    } @else if (tab() === 'team') {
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
    } @else {
      <div class="card">
        <form class="toolbar" (ngSubmit)="applyExplorerFilter()">
          <input class="input" name="eq" type="search" placeholder="Search action, actor, invoice, note…" aria-label="Search activity" [(ngModel)]="explorerForm.q" />
          <select class="select" name="esource" aria-label="Filter by source" [(ngModel)]="explorerForm.source">
            <option value="">All sources</option>
            <option value="admin">Admin actions</option>
            <option value="activity">User &amp; system activity</option>
          </select>
          <select class="select" name="ecategory" aria-label="Filter by category" [(ngModel)]="explorerForm.category">
            <option value="">All categories</option>
            <option value="security">Security</option>
            <option value="finance">Finance</option>
            <option value="account">Account</option>
            <option value="team">Team</option>
            <option value="platform">Platform</option>
            <option value="system">System</option>
            <option value="other">Other</option>
          </select>
          <input class="input" style="max-width: 190px" name="eaction" placeholder="Exact-ish action (e.g. auth.login)" aria-label="Filter by action" [(ngModel)]="explorerForm.action" />
          <input class="input" style="max-width: 220px" name="euser" placeholder="User ID (24-char)" aria-label="Filter by user ID" [(ngModel)]="explorerForm.userId" />
          <input class="input" style="max-width: 150px" type="date" name="efrom" aria-label="From date" [(ngModel)]="explorerForm.from" />
          <input class="input" style="max-width: 150px" type="date" name="eto" aria-label="To date" [(ngModel)]="explorerForm.to" />
          <button class="btn btn-primary" type="submit">Filter</button>
          <button class="btn btn-sm" type="button" [disabled]="exporting()" (click)="exportExplorerCsv()">{{ exporting() ? 'Exporting…' : 'Export CSV' }}</button>
        </form>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>When</th><th>Source</th><th>Category</th><th>Actor</th><th>Action</th><th>Target</th><th class="num">Amount</th><th>Details</th></tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="8" class="empty">Loading activity…</td></tr>
              } @else {
                @for (r of explorerItems(); track r.id) {
                  <tr>
                    <td class="num small">{{ date(r.createdAt) }}</td>
                    <td><span [class]="r.source === 'admin' ? 'badge badge-purple' : 'badge badge-blue'">{{ r.source === 'admin' ? 'admin' : 'activity' }}</span></td>
                    <td><span class="badge badge-grey">{{ categoryLabel(r.category) }}</span></td>
                    <td>
                      @if (r.userId) { <a [routerLink]="['/users', r.userId]">{{ r.actorName || 'Account' }}</a> } @else { {{ r.actorName || '—' }} }
                      <div class="muted small">{{ r.actorType }}@if (r.actorPhone) { · {{ r.actorPhone }} }</div>
                    </td>
                    <td class="mono small">{{ r.action }}</td>
                    <td class="mono small">
                      {{ r.entityType || '—' }}
                      @if (r.entityId) { <div class="muted small">{{ r.entityId }}</div> }
                      @if (r.invoiceNumber) { <div class="muted small">#{{ r.invoiceNumber }}</div> }
                    </td>
                    <td class="num">{{ r.amountMinor !== null ? money(r.amountMinor, r.currencyCode) : '—' }}</td>
                    <td class="small"><span class="mono">{{ explorerDetail(r) }}</span></td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="empty">No activity matches these filters.</td></tr>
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
  readonly explorerItems = signal<AdminAuditExplorerRow[]>([]);
  readonly actionFilter = signal('');
  readonly exporting = signal(false);
  explorerForm = { q: '', source: '', category: '', action: '', userId: '', from: '', to: '' };
  private explorerApplied = { ...this.explorerForm };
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

  applyExplorerFilter(): void {
    this.explorerApplied = { ...this.explorerForm };
    this.load(1);
  }

  private explorerQuery(page: number): Record<string, string | number | undefined> {
    const a = this.explorerApplied;
    return {
      page,
      limit: 50,
      q: a.q.trim() || undefined,
      source: a.source || undefined,
      category: a.category || undefined,
      action: a.action.trim() || undefined,
      userId: a.userId.trim() || undefined,
      from: a.from || undefined,
      to: a.to || undefined,
    };
  }

  load(page = 1): void {
    this.loading.set(true);
    this.error.set('');
    if (this.tab() === 'explorer') {
      const q = this.explorerQuery(page);
      this.api.auditExplorer(q).subscribe({
        next: (res) => {
          this.explorerItems.set(res.items);
          this.total.set(res.total);
          this.page.set(res.page);
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err, 'Could not load activity explorer.'));
          this.loading.set(false);
        },
      });
      return;
    }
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

  categoryLabel(category: string): string {
    const labels: Record<string, string> = {
      security: 'Security',
      finance: 'Finance',
      account: 'Account',
      team: 'Team',
      platform: 'Platform',
      system: 'System',
      admin: 'Admin',
      other: 'Other',
    };
    return labels[category] || category;
  }

  explorerDetail(r: AdminAuditExplorerRow): string {
    const payload = r.meta && Object.keys(r.meta).length ? r.meta : r.after || r.before || {};
    return this.json(payload);
  }

  exportExplorerCsv(): void {
    if (this.exporting()) return;
    this.exporting.set(true);
    const q = this.explorerQuery(1);
    delete q['page'];
    delete q['limit'];
    this.api.auditExplorerCsv(q).subscribe({
      next: (blob) => {
        this.exporting.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'receipts-online-audit.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      },
      error: (err: unknown) => {
        this.exporting.set(false);
        this.error.set(apiErrorMessage(err, 'Could not export the activity log.'));
      },
    });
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
