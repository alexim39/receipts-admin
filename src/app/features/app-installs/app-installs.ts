import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/api.service';
import {
  apiErrorMessage,
  appEventBadgeClass,
  appEventLabel,
  appPlatformLabel,
  appSourceLabel,
  formatDate,
  formatRate,
} from '../../core/format.utils';
import { AppInstallDailyRow, AppInstallPlatformRow, AppInstallsStats } from '../../core/models';

/**
 * App downloads & installs (admin):
 *  - summary: unique device installs, download clicks, install rate, native prompt outcomes,
 *    standalone launches and install guide opens
 *  - last N WAT days chart + daily table
 *  - per-platform breakdown (Android, iPhone/iPad, desktop Chrome/Edge, macOS Safari, other)
 *  - latest raw events (linked to the signed-in user when available)
 */
@Component({
  selector: 'app-admin-app-installs',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="topbar">
      <div>
        <h1>App downloads &amp; installs</h1>
        <p class="sub">Track how users download and install the Receipts.online app on phones and desktops.</p>
      </div>
      <div class="range-row">
        <div class="pill-tabs" role="group" aria-label="Chart range">
          <button type="button" class="btn btn-sm" [class.active]="days() === 7" (click)="setDays(7)">7 days</button>
          <button type="button" class="btn btn-sm" [class.active]="days() === 30" (click)="setDays(30)">30 days</button>
          <button type="button" class="btn btn-sm" [class.active]="days() === 90" (click)="setDays(90)">90 days</button>
        </div>
        <button class="btn btn-sm" type="button" [disabled]="loading()" (click)="load()">
          {{ loading() ? 'Refreshing…' : 'Refresh' }}
        </button>
      </div>
    </div>

    @if (loading() && !data()) {
      <div class="card"><div class="boot">Loading app install statistics…</div></div>
    }

    @if (error()) {
      <div class="card">
        <div class="error-box" role="alert">{{ error() }}</div>
        <button class="btn" type="button" (click)="load()">Retry</button>
      </div>
    }

    @if (data(); as s) {
      <div class="stat-grid">
        <div class="stat accent">
          <div class="label">App installs</div>
          <div class="value">{{ s.summary.installs.total }}</div>
          <div class="sub">
            unique devices · {{ s.summary.installs.today }} today · {{ s.summary.installs.last7d }} in 7 days ·
            {{ s.summary.installs.last30d }} in 30 days
          </div>
        </div>
        <div class="stat">
          <div class="label">Download clicks</div>
          <div class="value">{{ s.summary.downloads.total }}</div>
          <div class="sub">
            {{ s.summary.downloads.uniqueDevices }} device{{ s.summary.downloads.uniqueDevices === 1 ? '' : 's' }} ·
            {{ s.summary.downloads.today }} today · {{ s.summary.downloads.last30d }} in 30 days
          </div>
        </div>
        <div class="stat">
          <div class="label">Install rate</div>
          <div class="value">{{ rate(s.summary.installRate) }}</div>
          <div class="sub">download devices that installed ÷ all devices that clicked Download</div>
        </div>
        <div class="stat">
          <div class="label">Native prompt accepted</div>
          <div class="value">{{ s.summary.prompts.accepted }}</div>
          <div class="sub">
            {{ s.summary.prompts.dismissed }} dismissed · {{ rate(s.summary.prompts.acceptRate) }} accept rate
          </div>
        </div>
        <div class="stat">
          <div class="label">Installed app launches</div>
          <div class="value">{{ s.summary.standaloneLaunches.total }}</div>
          <div class="sub">
            {{ s.summary.standaloneLaunches.uniqueDevices }} device{{ s.summary.standaloneLaunches.uniqueDevices === 1 ? '' : 's' }} ·
            {{ s.summary.standaloneLaunches.today }} today · {{ s.summary.standaloneLaunches.last30d }} in 30 days
          </div>
        </div>
        <div class="stat">
          <div class="label">Install guides opened</div>
          <div class="value">{{ s.summary.guideOpens.total }}</div>
          <div class="sub">
            iPhone/iPad, macOS Safari &amp; manual steps · {{ s.summary.guideOpens.last30d }} in 30 days
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div>
          <!-- ============ Activity chart + daily table ============ -->
          <div class="card">
            <h2>Download &amp; install activity <span class="count">· last {{ days() }} days (WAT)</span></h2>
            <div class="chart" role="img" [attr.aria-label]="chartAria()">
              @for (d of s.daily; track d.day) {
                <div class="bar-col" [title]="dayTitle(d)">
                  <div class="bar-stack">
                    <span class="bar b-dl" [style.height.px]="barHeight(d.downloadClicks)"></span>
                    <span class="bar b-in" [style.height.px]="barHeight(d.installs)"></span>
                    <span class="bar b-ln" [style.height.px]="barHeight(d.standaloneLaunches)"></span>
                  </div>
                </div>
              }
            </div>
            <div class="axis-labels">
              <span>{{ s.daily.length ? s.daily[0].day : '' }}</span>
              <span>{{ s.daily.length ? s.daily[s.daily.length - 1].day : '' }}</span>
            </div>
            <div class="chart-legend">
              <span><span class="legend-dot b-dl"></span>Download clicks</span>
              <span><span class="legend-dot b-in"></span>New installs</span>
              <span><span class="legend-dot b-ln"></span>Installed app launches</span>
            </div>

            <h3 class="subhead">Daily breakdown</h3>
            <div class="table-wrap daily-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Day</th>
                    <th class="num">Download clicks</th>
                    <th class="num">New installs</th>
                    <th class="num">Launches</th>
                    <th class="num">Prompts accepted</th>
                    <th class="num">Prompts dismissed</th>
                    <th class="num">Guides opened</th>
                  </tr>
                </thead>
                <tbody>
                  @for (d of dailyDesc(); track d.day) {
                    <tr>
                      <td class="mono">{{ d.day }}</td>
                      <td class="num">{{ d.downloadClicks }}</td>
                      <td class="num">{{ d.installs }}</td>
                      <td class="num">{{ d.standaloneLaunches }}</td>
                      <td class="num">{{ d.promptAccepted }}</td>
                      <td class="num">{{ d.promptDismissed }}</td>
                      <td class="num">{{ d.guideOpens }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="7" class="empty">No daily activity yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          <!-- ============ Recent events ============ -->
          <div class="card">
            <h2>Recent install activity <span class="count">· latest {{ s.recentEvents.length }}</span></h2>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Event</th>
                    <th>Platform</th>
                    <th>Where</th>
                    <th>Account</th>
                  </tr>
                </thead>
                <tbody>
                  @for (e of s.recentEvents; track e.id) {
                    <tr>
                      <td class="small">{{ date(e.createdAt, true) }}</td>
                      <td><span [class]="eventClass(e.event)">{{ eventLabel(e.event) }}</span></td>
                      <td class="small">{{ platform(e.platform) }}</td>
                      <td class="small">
                        {{ source(e.source) }}
                        @if (e.path) {
                          <div class="muted mono">{{ e.path }}</div>
                        }
                      </td>
                      <td class="small">
                        @if (e.userId) {
                          <a [routerLink]="['/users', e.userId]">{{ e.userName || 'User' }}</a>
                          @if (e.businessName) {
                            <div class="muted">{{ e.businessName }}</div>
                          }
                        } @else {
                          <span class="muted">Guest (not signed in)</span>
                        }
                      </td>
                    </tr>
                  } @empty {
                    <tr><td colspan="5" class="empty">No app download or install activity yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div>
          <!-- ============ By platform ============ -->
          <div class="card">
            <h2>By platform</h2>
            <div class="table-wrap">
              <table class="platform-table">
                <thead>
                  <tr>
                    <th>Platform</th>
                    <th class="num">Downloads</th>
                    <th class="num">Installs</th>
                    <th class="num">Launches</th>
                    <th class="num">Devices</th>
                    <th>Last activity</th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of platformRows(); track p.platform) {
                    <tr>
                      <td>
                        {{ platform(p.platform) }}
                        @if (p.guideOpens || p.promptAccepted || p.promptDismissed) {
                          <div class="muted small">
                            @if (p.promptAccepted) { {{ p.promptAccepted }} accepted }
                            @if (p.promptDismissed) { · {{ p.promptDismissed }} dismissed }
                            @if (p.guideOpens) { · {{ p.guideOpens }} guide{{ p.guideOpens === 1 ? '' : 's' }} opened }
                          </div>
                        }
                      </td>
                      <td class="num">{{ p.downloadClicks }}</td>
                      <td class="num">{{ p.installed }}</td>
                      <td class="num">{{ p.standaloneLaunches }}</td>
                      <td class="num">{{ p.uniqueDevices }}</td>
                      <td class="small">{{ date(p.lastEventAt) }}</td>
                    </tr>
                  } @empty {
                    <tr><td colspan="6" class="empty">No platform activity yet.</td></tr>
                  }
                </tbody>
              </table>
            </div>
            <p class="hint">
              Platform is detected from the user’s browser (“Desktop Chrome / Edge” covers Windows, macOS and Linux).
              “Installs” counts <span class="mono">appinstalled</span> events; on iPhone/iPad and Safari the first
              standalone launch confirms the install.
            </p>
          </div>

          <!-- ============ How metrics are counted ============ -->
          <div class="card">
            <h2>How these metrics are counted</h2>
            <ul class="guide-list">
              <li>
                <strong>Download click</strong> — someone tapped any “Download app” button (top bar, install banner, landing
                page, account page or install guide). Counted once per device per day.
              </li>
              <li>
                <strong>App installed</strong> — the browser fired <span class="mono">appinstalled</span> after the native
                install dialog. Counted once per device.
              </li>
              <li>
                <strong>App installs (unique devices)</strong> — devices with an <span class="mono">appinstalled</span> event
                or at least one standalone launch. On iPhone/iPad and Safari (no install event), the first standalone launch
                marks the device as installed.
              </li>
              <li>
                <strong>Installed app launches</strong> — the installed app was opened in standalone mode; counted once per
                device per day.
              </li>
              <li>
                <strong>Install guide opened</strong> — platform instructions were shown (iPhone/iPad, macOS Safari, other
                browsers, or after dismissing the native prompt).
              </li>
              <li>
                <strong>Native prompt accepted / dismissed</strong> — outcome of Chrome/Edge’s secure install dialog.
              </li>
              <li>
                <strong>Install rate</strong> — devices that clicked Download and have install evidence, divided by all
                devices that clicked Download (always ≤ 100%). Installs made from the browser menu without clicking our
                button count as installs, but not as conversions.
              </li>
            </ul>
            <p class="hint">{{ s.note }}</p>
            <p class="hint">
              Snapshot generated {{ date(s.generatedAt, true) }}. <a routerLink="/overview">Back to overview →</a>
            </p>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .range-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .chart {
        display: flex;
        align-items: flex-end;
        gap: 3px;
        height: 124px;
        padding: 6px 2px 0;
        border-bottom: 1px solid var(--border);
        overflow-x: auto;
      }
      .bar-col {
        flex: 1 1 0;
        min-width: 6px;
        height: 100%;
        display: flex;
        align-items: flex-end;
        justify-content: center;
      }
      .bar-stack {
        height: 100%;
        width: 100%;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        gap: 1px;
      }
      .bar {
        display: block;
        width: 30%;
        max-width: 6px;
        min-width: 2px;
        border-radius: 3px 3px 0 0;
      }
      .b-dl {
        background: #94a3b8;
      }
      .b-in {
        background: #008751;
      }
      .b-ln {
        background: #3b82f6;
      }
      .axis-labels {
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        color: var(--muted);
        margin-top: 4px;
      }
      .chart-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 16px;
        font-size: 12px;
        color: var(--muted);
        margin-top: 8px;
      }
      .chart-legend > span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .legend-dot {
        width: 9px;
        height: 9px;
        border-radius: 2px;
        display: inline-block;
      }
      .daily-scroll {
        max-height: 250px;
        overflow-y: auto;
        margin-top: 6px;
        border-top: 1px solid var(--border);
      }
      .daily-scroll thead th {
        position: sticky;
        top: 0;
        background: var(--surface);
        z-index: 1;
      }
      .daily-scroll td:first-child {
        white-space: nowrap;
      }
      .daily-scroll th,
      .daily-scroll td,
      .platform-table th,
      .platform-table td {
        padding: 7px 6px;
        font-size: 12px;
      }
      .daily-scroll th,
      .platform-table th {
        white-space: normal;
        line-height: 1.25;
        vertical-align: bottom;
      }
      .guide-list {
        margin: 0 0 10px;
        padding-left: 18px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-size: 13px;
        color: var(--muted);
      }
      .guide-list strong {
        color: var(--ink);
      }
    `,
  ],
})
export class AdminAppInstallsPage implements OnInit {
  private api = inject(AdminApiService);

  readonly data = signal<AppInstallsStats | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly days = signal(30);

  readonly dailyDesc = computed<AppInstallDailyRow[]>(() => [...(this.data()?.daily || [])].reverse());

  readonly chartMax = computed(() => {
    const d = this.data();
    if (!d) return 1;
    let max = 1;
    for (const row of d.daily) {
      max = Math.max(max, row.downloadClicks, row.installs, row.standaloneLaunches);
    }
    return max;
  });

  readonly platformRows = computed<AppInstallPlatformRow[]>(() =>
    (this.data()?.byPlatform || []).filter(
      (p) =>
        p.uniqueDevices > 0 ||
        p.downloadClicks > 0 ||
        p.installed > 0 ||
        p.standaloneLaunches > 0 ||
        p.promptAccepted > 0 ||
        p.promptDismissed > 0 ||
        p.guideOpens > 0
    )
  );

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.appInstalls(this.days()).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load app install statistics.'));
        this.loading.set(false);
      },
    });
  }

  setDays(days: number): void {
    if (this.days() === days) return;
    this.days.set(days);
    this.load();
  }

  date(value: string | null | undefined, withTime = false): string {
    return formatDate(value, withTime);
  }

  platform(value: string | null | undefined): string {
    return appPlatformLabel(value);
  }

  eventLabel(value: string | null | undefined): string {
    return appEventLabel(value);
  }

  eventClass(value: string | null | undefined): string {
    return appEventBadgeClass(value);
  }

  source(value: string | null | undefined): string {
    return appSourceLabel(value);
  }

  rate(value: number | null | undefined): string {
    return formatRate(value);
  }

  barHeight(value: number): number {
    const v = Number(value) || 0;
    if (v <= 0) return 0;
    return Math.max(4, Math.round((v / this.chartMax()) * 100));
  }

  dayTitle(d: AppInstallDailyRow): string {
    return `${d.day}: ${d.downloadClicks} download click${d.downloadClicks === 1 ? '' : 's'}, ${d.installs} new install${d.installs === 1 ? '' : 's'}, ${d.standaloneLaunches} launch${d.standaloneLaunches === 1 ? '' : 'es'}, ${d.guideOpens} guide${d.guideOpens === 1 ? '' : 's'} opened`;
  }

  chartAria(): string {
    const s = this.data();
    if (!s) return 'App download and install activity';
    return `Last ${this.days()} days: ${s.summary.downloads.total} download clicks, ${s.summary.installs.total} installs, ${s.summary.standaloneLaunches.total} installed app launches`;
  }
}
