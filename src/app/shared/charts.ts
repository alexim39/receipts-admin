import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface ChartPoint {
  label: string;
  value: number;
}

/** Lightweight theme-aware SVG line chart (no external chart library, CSP-safe). */
@Component({
  selector: 'app-admin-line-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart-line-wrap">
      <svg
        class="chart-line"
        [attr.viewBox]="'0 0 ' + W + ' ' + height()"
        preserveAspectRatio="none"
        role="img"
        [attr.aria-label]="ariaLabel() || 'Trend chart'"
      >
        @for (gy of gridYs(); track gy) {
          <line x1="0" [attr.y1]="gy" [attr.x2]="W" [attr.y2]="gy" class="chart-grid-line" />
        }
        @if (points().length > 0) {
          <path [attr.d]="areaPath()" [attr.fill]="color()" fill-opacity="0.12" />
          <polyline [attr.points]="polyline()" fill="none" [attr.stroke]="color()" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
          @for (p of dots(); track p.i) {
            <circle [attr.cx]="p.x" [attr.cy]="p.y" r="3" [attr.fill]="color()">
              <title>{{ p.label }}: {{ formatValue(p.value) }}</title>
            </circle>
          }
        }
      </svg>
      @if (!compact() && points().length > 0) {
        <div class="chart-xlabels">
          @for (p of xTicks(); track p.label) {
            <span>{{ p.label }}</span>
          }
        </div>
      }
    </div>
  `,
})
export class AdminLineChartComponent {
  readonly W = 600;
  readonly points = input<ChartPoint[]>([]);
  readonly height = input(170);
  readonly color = input('#10b981');
  readonly compact = input(false);
  readonly prefix = input('');
  readonly suffix = input('');
  readonly ariaLabel = input('');

  private readonly pad = computed(() => (this.compact() ? 6 : 14));
  readonly maxValue = computed(() => {
    const values = this.points().map((p) => Number(p.value) || 0);
    return Math.max(1, ...values);
  });
  readonly gridYs = computed(() => {
    const h = this.height();
    const p = this.pad();
    return [p, Math.round((h - p + p) / 2 + 0), h - p];
  });
  readonly dots = computed(() => {
    const pts = this.points();
    const h = this.height();
    const p = this.pad();
    const max = this.maxValue();
    const n = pts.length;
    return pts.map((pt, i) => {
      const x = n <= 1 ? this.W / 2 : p + (i * (this.W - 2 * p)) / (n - 1);
      const y = h - p - ((Number(pt.value) || 0) / max) * (h - 2 * p);
      return { i, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, label: pt.label, value: pt.value };
    });
  });
  readonly polyline = computed(() => this.dots().map((d) => `${d.x},${d.y}`).join(' '));
  readonly areaPath = computed(() => {
    const dots = this.dots();
    if (!dots.length) return '';
    const base = this.height() - this.pad();
    return `M ${dots[0].x} ${base} ` + dots.map((d) => `L ${d.x} ${d.y}`).join(' ') + ` L ${dots[dots.length - 1].x} ${base} Z`;
  });
  readonly xTicks = computed(() => {
    const pts = this.points();
    if (pts.length <= 3) return pts;
    return [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]];
  });
  formatValue(value: number): string {
    return `${this.prefix()}${Number(value).toLocaleString('en-NG')}${this.suffix()}`;
  }
}

/** CSS bar chart with labels/hints (no dependency, responsive). */
@Component({
  selector: 'app-admin-bar-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart-bars" [style.min-height.px]="height()" role="img" [attr.aria-label]="ariaLabel() || 'Bar chart'">
      @for (item of items(); track item.label) {
        <div class="chart-bar-col" [title]="item.label + ': ' + formatValue(item.value) + (item.hint ? ' · ' + item.hint : '')">
          <span class="chart-bar-value">{{ formatValue(item.value) }}</span>
          <div class="chart-bar-track">
            <div class="chart-bar" [style.height.%]="barHeight(item.value)" [style.background]="item.color || color()"></div>
          </div>
          <span class="chart-bar-label">{{ item.label }}</span>
        </div>
      } @empty {
        <div class="muted small" style="padding: 20px">No data yet.</div>
      }
    </div>
  `,
})
export class AdminBarChartComponent {
  readonly items = input<{ label: string; value: number; hint?: string; color?: string }[]>([]);
  readonly height = input(170);
  readonly color = input('#10b981');
  readonly prefix = input('');
  readonly suffix = input('');
  readonly ariaLabel = input('');
  readonly maxValue = computed(() => Math.max(1, ...this.items().map((i) => Number(i.value) || 0)));
  barHeight(value: number): number {
    return Math.max(2, Math.round(((Number(value) || 0) / this.maxValue()) * 100));
  }
  formatValue(value: number): string {
    const n = Number(value) || 0;
    return `${this.prefix()}${n.toLocaleString('en-NG')}${this.suffix()}`;
  }
}

/** Donut/ring chart using a conic-gradient (no SVG path math needed). */
@Component({
  selector: 'app-admin-donut',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="donut-wrap">
      <div class="donut" [style.background]="gradient()" role="img" [attr.aria-label]="ariaLabel() || 'Distribution'">
        <div class="donut-hole">
          <strong>{{ centerValue() }}</strong>
          <span>{{ centerLabel() }}</span>
        </div>
      </div>
      <div class="donut-legend">
        @for (s of segments(); track s.label) {
          <div class="donut-legend-row">
            <span class="donut-dot" [style.background]="s.color"></span>
            <span class="grow">{{ s.label }}</span>
            <span class="muted small">{{ s.value }} · {{ pct(s.value) }}%</span>
          </div>
        }
      </div>
    </div>
  `,
})
export class AdminDonutComponent {
  readonly segments = input<{ label: string; value: number; color: string }[]>([]);
  readonly centerLabel = input('total');
  readonly centerValue = input<string | number>('');
  readonly ariaLabel = input('');
  readonly total = computed(() => this.segments().reduce((sum, s) => sum + (Number(s.value) || 0), 0));
  readonly gradient = computed(() => {
    const segs = this.segments();
    const total = this.total();
    if (!total) return 'conic-gradient(#1b2b24 0deg 360deg)';
    let acc = 0;
    const parts = segs.map((s) => {
      const start = (acc / total) * 360;
      acc += Number(s.value) || 0;
      const end = (acc / total) * 360;
      return `${s.color} ${start}deg ${end}deg`;
    });
    return `conic-gradient(${parts.join(', ')})`;
  });
  pct(value: number): string {
    const total = this.total();
    if (!total) return '0';
    return String(Math.round(((Number(value) || 0) / total) * 100));
  }
}
