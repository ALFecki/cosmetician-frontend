import { Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, filter, map, of, Subject, switchMap } from 'rxjs';
import {
    AdminAnalyticsService,
    AnalyticsFunnel,
    AnalyticsMetrics,
    AnalyticsReport,
    AnalyticsTableRow,
} from '../../services/admin-analytics.service';
import {
    AnalyticsPeriod,
    earliestAnalyticsDate,
    formatAnalyticsDate,
    minskToday,
    parseAnalyticsPeriod,
    previousAnalyticsPeriod,
    trailingAnalyticsPeriod,
} from '../../utils/analytics-period';
import { analyticsTables, AnalyticsTableColumn } from './analytics-tables';

const number = new Intl.NumberFormat('ru-BY', { maximumFractionDigits: 1 });
const money = new Intl.NumberFormat('ru-BY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface FunnelStep {
    key: Exclude<keyof AnalyticsFunnel, 'device'>;
    label: string;
}

@Component({
    selector: 'app-admin-analytics',
    templateUrl: './admin-analytics.component.html',
    styleUrl: './admin-analytics.component.scss',
    imports: [FormsModule, RouterLink],
})
export class AdminAnalyticsComponent {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly analytics = inject(AdminAnalyticsService);
    private readonly reload = new Subject<AnalyticsPeriod>();

    readonly presets = [
        { days: 1, title: 'Сегодня' },
        { days: 7, title: '7 дней' },
        { days: 30, title: '30 дней' },
    ];
    readonly cards: { key: keyof AnalyticsMetrics; title: string; status: string | null }[] = [
        { key: 'salesCents', title: 'Выручка', status: 'Completed' },
        { key: 'orders', title: 'Оформлено заказов', status: '' },
        { key: 'completed', title: 'Завершено', status: 'Completed' },
        { key: 'cancelled', title: 'Отменено', status: 'Cancelled' },
        { key: 'averageCents', title: 'Средний чек', status: null },
        { key: 'deliveryCents', title: 'Доставка', status: null },
    ];
    readonly chartOptions: { key: keyof AnalyticsMetrics; title: string }[] = [
        { key: 'salesCents', title: 'Выручка' },
        { key: 'orders', title: 'Оформленные заказы' },
        { key: 'visits', title: 'Визиты' },
    ];
    readonly devices: { key: AnalyticsFunnel['device']; title: string }[] = [
        { key: 'all', title: 'Все устройства' },
        { key: 'mobile', title: 'Мобильные' },
        { key: 'desktop', title: 'Компьютеры' },
    ];
    readonly steps: FunnelStep[] = [
        { key: 'visits', label: 'Визит' },
        { key: 'productViews', label: 'Открыли карточку товара' },
        { key: 'cartAdds', label: 'Добавили в корзину' },
        { key: 'checkoutStarts', label: 'Начали оформление' },
        { key: 'orders', label: 'Оформили заказ' },
    ];
    readonly checkoutGroups: { title: string; steps: FunnelStep[] }[] = [
        {
            title: 'Подтверждение по SMS',
            steps: [
                { key: 'smsRequested', label: 'Запросили код' },
                { key: 'smsVerified', label: 'Подтвердили код' },
                { key: 'smsResent', label: 'Запросили код повторно' },
                { key: 'smsAlreadyVerified', label: 'Номер подтверждён ранее' },
            ],
        },
        {
            title: 'Доставка',
            steps: [
                { key: 'deliveryOutside', label: 'Увидели предупреждение о зоне доставки' },
                { key: 'deliveryRecovered', label: 'Продолжили с доступным способом' },
            ],
        },
        {
            title: 'Онлайн-оплата',
            steps: [
                { key: 'paymentRedirect', label: 'Перешли к оплате' },
                { key: 'paymentPaid', label: 'Оплатили' },
                { key: 'paymentFailed', label: 'Столкнулись с ошибкой оплаты' },
            ],
        },
    ];
    readonly tables = analyticsTables;
    readonly formatDate = formatAnalyticsDate;
    readonly earliestDate = earliestAnalyticsDate;

    report: AnalyticsReport | null = null;
    period = trailingAnalyticsPeriod(7);
    draftFrom = this.period.from;
    draftTo = this.period.to;
    invalidPeriod = false;
    loading = true;
    failed = false;
    chartMetric: keyof AnalyticsMetrics = 'salesCents';
    device: AnalyticsFunnel['device'] = 'all';

    constructor() {
        this.reload
            .pipe(
                switchMap(period => {
                    this.report = null;
                    this.loading = true;
                    this.failed = false;
                    return this.analytics.report(period).pipe(catchError(() => of(null)));
                }),
                takeUntilDestroyed(),
            )
            .subscribe(report => {
                this.report = report;
                this.loading = false;
                this.failed = report === null;
            });

        this.route.queryParamMap
            .pipe(
                filter(query => query.get('section') === 'analytics'),
                map(query => parseAnalyticsPeriod(query.get('from'), query.get('to')) ?? trailingAnalyticsPeriod(7)),
                distinctUntilChanged((first, second) => first.from === second.from && first.to === second.to),
                takeUntilDestroyed(),
            )
            .subscribe(period => {
                this.period = period;
                this.draftFrom = period.from;
                this.draftTo = period.to;
                this.invalidPeriod = false;
                this.refresh();
            });
    }

    get today(): string {
        return minskToday();
    }

    get previousPeriod(): AnalyticsPeriod {
        return previousAnalyticsPeriod(this.period);
    }

    get selectedFunnel(): AnalyticsFunnel | undefined {
        return this.report?.funnel.find(row => row.device === this.device);
    }

    get chartMax(): number {
        return Math.max(0, ...(this.report?.daily.map(day => day[this.chartMetric]) ?? []));
    }

    get activityChartMax(): number {
        return (this.report?.activity?.daily ?? []).reduce((maximum, day) => Math.max(maximum, day.views, day.clicks), 0);
    }

    get chartTitle(): string {
        return this.chartOptions.find(option => option.key === this.chartMetric)?.title ?? '';
    }

    refresh(): void {
        this.reload.next(this.period);
    }

    hasTracking(to: string): boolean {
        const since = this.report?.trackingSince;
        return !!since && to >= since;
    }

    matchesPreset(days: number): boolean {
        const preset = trailingAnalyticsPeriod(days);
        return this.period.from === preset.from && this.period.to === preset.to;
    }

    selectPreset(days: number): void {
        this.setPeriod(trailingAnalyticsPeriod(days));
    }

    applyPeriod(): void {
        const period = parseAnalyticsPeriod(this.draftFrom, this.draftTo);
        this.invalidPeriod = !period;
        if (period) this.setPeriod(period);
    }

    private setPeriod(period: AnalyticsPeriod): void {
        this.draftFrom = period.from;
        this.draftTo = period.to;
        this.invalidPeriod = false;
        void this.router.navigate([], { relativeTo: this.route, queryParams: { section: 'analytics', ...period } });
    }

    ordersQuery(status: string) {
        return { section: 'orders', ...this.period, status: status || null };
    }

    formatCount(value: number): string {
        return number.format(value);
    }

    formatMetric(key: keyof AnalyticsMetrics | AnalyticsTableColumn['key'], value: number, withCurrency = true): string {
        return key.endsWith('Cents') ? money.format(value / 100) + (withCurrency ? ' BYN' : '') : number.format(value);
    }

    formatCell(row: AnalyticsTableRow, column: AnalyticsTableColumn): string {
        if (column.key === 'conversion') return this.formatShare(row.orders ?? 0, row.views ?? 0);
        const value = row[column.key];
        return typeof value !== 'number' || (column.behavioral && !this.hasTracking(this.period.to))
            ? '—'
            : this.formatMetric(column.key, value);
    }

    formatShare(count: number, total: number): string {
        return total ? `${number.format((count / total) * 100)} %` : '—';
    }

    formatChange(current: number, previous: number): string {
        const change = ((current - previous) / previous) * 100;
        return `${change > 0 ? '+' : ''}${number.format(change)} %`;
    }
}
