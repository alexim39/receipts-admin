import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { AdminApiService } from '../../core/api.service';
import { apiErrorMessage, formatDate } from '../../core/format.utils';
import { AuditRow } from '../../core/models';

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>Audit log</h1>
        <p class="sub">Every manual admin action is recorded here — plan changes, payment flag decisions and more.</p>
      </div>
    </div>

    @if (error()) {
      <div class="card">
        <div class="error-box" role="alert">{{ error() }}</div>
        <button class="btn" type="button" (click)="load(page())">Retry</button>
      </div>
    }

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

  readonly items = signal<AuditRow[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly loading = signal(true);
  readonly error = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  load(page = 1): void {
    this.loading.set(true);
    this.error.set('');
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
  }

  goTo(page: number): void {
    if (page < 1 || page > this.totalPages() || this.loading()) return;
    this.load(page);
  }

  date(value: string | null | undefined): string {
    return formatDate(value, true);
  }

  json(value: unknown): string {
    try {
      return JSON.stringify(value || {}).slice(0, 220);
    } catch {
      return '';
    }
  }
}
