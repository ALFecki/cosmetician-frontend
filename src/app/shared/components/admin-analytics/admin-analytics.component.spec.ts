import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { MaintenanceService } from '../../services/maintenance.service';
import { AdminPanelSwitcherComponent } from '../admin-panel-switcher/admin-panel-switcher.component';

const from = '2026-01-01';
const to = '2026-01-07';
const metrics = {
    orders: 10,
    completed: 8,
    cancelled: 1,
    salesCents: 56050,
    deliveryCents: 2000,
    averageCents: 7006,
    visits: 20,
    converted: 5,
    repeatCustomers: 2,
    customers: 8,
};
const funnel = {
    visits: 20,
    productViews: 14,
    cartAdds: 10,
    checkoutStarts: 7,
    orders: 5,
    productToCart: 8,
    cartToCheckout: 7,
    checkoutToOrder: 5,
    smsRequested: 6,
    smsVerified: 5,
    smsResent: 1,
    smsAlreadyVerified: 0,
    deliveryOutside: 1,
    deliveryRecovered: 1,
    paymentRedirect: 4,
    paymentPaid: 3,
    paymentFailed: 1,
};
const report = {
    from,
    to,
    trackingSince: from,
    current: metrics,
    previous: { ...metrics, salesCents: 50000, visits: 0, converted: 0 },
    daily: [{ ...metrics, date: from }],
    funnel: [
        { ...funnel, device: 'all' },
        { ...funnel, device: 'mobile', visits: 16, productViews: 12, orders: 4 },
        { ...funnel, device: 'desktop', visits: 4, productViews: 2, orders: 1 },
    ],
    tables: { products: [{ label: 'Крем для лица', units: 12, amountCents: 56050 }] },
    activity: {
        pages: [{ label: 'Каталог', count: 132 }],
        clicks: [{ label: 'Открытие цены', count: 37 }],
    },
};

describe('Admin analytics', () => {
    let http: HttpTestingController;
    let harness: RouterTestingHarness;
    let router: Router;

    beforeEach(async () => {
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: 'admin', component: AdminPanelSwitcherComponent }]),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: MaintenanceService, useValue: { getMaintenanceStatus: () => of({ enabled: false }) } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        router = TestBed.inject(Router);
        harness = await RouterTestingHarness.create(`/admin?section=analytics&from=${from}&to=${to}`);
    });

    afterEach(() => http.verify());

    function loadReport() {
        return http.expectOne(request => request.method === 'GET' && request.url.endsWith('/analytics/report'));
    }

    it('shows aggregate views and clicks even if no consented visits have been recorded', () => {
        loadReport().flush({ ...report, trackingSince: null, funnel: [] });
        harness.detectChanges();
        const root = harness.routeNativeElement!;
        const activity = root.querySelector('#analytics-activity');
        expect(activity?.textContent).toContain('Каталог');
        expect(activity?.textContent).toContain('132');
        expect(activity?.textContent).toContain('Открытие цены');
        expect(activity?.textContent).toContain('37');
        expect(root.querySelector('#analytics-funnel')?.textContent).toContain('Нет доступных данных о визитах');
    });

    it('compares both activity series by day, including days with no activity', () => {
        loadReport().flush({
            ...report,
            activity: {
                ...report.activity,
                recordedSince: '2026-01-02',
                daily: [
                    { date: from, views: 0, clicks: 0 },
                    { date: '2026-01-02', views: 10, clicks: 3 },
                    { date: '2026-01-03', views: 0, clicks: 0 },
                    { date: '2026-01-04', views: 12, clicks: 0 },
                    { date: '2026-01-05', views: 0, clicks: 0 },
                    { date: '2026-01-06', views: 0, clicks: 0 },
                    { date: to, views: 0, clicks: 0 },
                ],
            },
        });
        harness.detectChanges();
        const chart = harness.routeNativeElement!.querySelector('#analytics-activity-daily');
        expect(chart?.querySelector('[aria-label="Просмотры и клики по дням"]')).not.toBeNull();
        expect(chart?.textContent).toContain('Первые данные доступны с 02.01.2026.');
        const rows = Array.from(chart?.querySelectorAll('tbody tr') ?? []);
        expect(rows.map(row => Array.from(row.querySelectorAll('td')).map(cell => cell.textContent?.trim()))).toEqual([
            ['0', '0'],
            ['10', '3'],
            ['0', '0'],
            ['12', '0'],
            ['0', '0'],
            ['0', '0'],
            ['0', '0'],
        ]);
        expect(rows[2]?.querySelector('time')?.dateTime).toBe('2026-01-03');
    });

    it('renders the chosen period, converts visits into rates, and follows a same-route link to filtered orders', async () => {
        const request = loadReport();
        expect(request.request.params.get('from')).toBe(from);
        expect(request.request.params.get('to')).toBe(to);
        request.flush(report);
        harness.detectChanges();
        const root = harness.routeNativeElement!;
        expect(root.querySelector('h1')?.textContent).toBe('Аналитика');
        expect(root.querySelector('app-admin-analytics')?.textContent).toContain('Крем для лица');
        expect(root.querySelector('#analytics-funnel')?.textContent).toContain('25');
        expect(root.querySelector('#analytics-funnel')?.textContent).toContain('70');
        Array.from(root.querySelectorAll('button'))
            .find(button => button.textContent?.trim() === 'Мобильные')
            ?.click();
        harness.detectChanges();
        expect(root.querySelector('#analytics-funnel')?.textContent).toContain('75');

        const completed = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href*="status=Completed"]')).find(link =>
            link.textContent?.includes('Завершено'),
        )!;
        completed.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        const orders = http.expectOne(request => request.method === 'POST' && request.url.endsWith('/admin/orders/search'));
        expect(orders.request.body).toEqual({ page: 1, limit: 20, status: 'Completed', q: '', sort: 'newest', from, to });
        orders.flush({ data: [], total: 0 });
        harness.detectChanges();
        expect(root.querySelector('h1')?.textContent).toBe('Заказы');
        expect(root.querySelector('app-admin-orders')?.textContent).toContain('01.01.2026');

        Array.from(root.querySelectorAll('button'))
            .find(button => button.textContent?.trim() === 'Убрать даты')!
            .click();
        await harness.fixture.whenStable();
        const withoutPeriod = http.expectOne(request => request.url.endsWith('/admin/orders/search'));
        expect(withoutPeriod.request.body).toEqual({ page: 1, limit: 20, status: 'Completed', q: '', sort: 'newest' });
        withoutPeriod.flush({ data: [], total: 0 });
    });

    it('retains historic order figures when tracking has not begun and falls back from an invalid date URL', async () => {
        loadReport().flush({ ...report, trackingSince: null, current: { ...metrics, visits: 0, converted: 0 }, funnel: [] });
        harness.detectChanges();
        const root = harness.routeNativeElement!;
        expect(root.querySelector('#analytics-funnel')?.textContent).toContain('Нет доступных данных о визитах');
        const completed = Array.from(root.querySelectorAll('a[href*="status=Completed"]')).find(link =>
            link.textContent?.includes('Завершено'),
        );
        expect(completed?.textContent?.trim().startsWith('8')).toBeTrue();

        await router.navigateByUrl('/admin?section=analytics&from=2026-02-30&to=2026-02-31');
        harness.detectChanges();
        const fallback = loadReport();
        expect(fallback.request.params.get('from')).not.toBe('2026-02-30');
        expect(fallback.request.params.get('to')).not.toBe('2026-02-31');
        fallback.flush({ ...report, from: fallback.request.params.get('from'), to: fallback.request.params.get('to') });
    });

    it('updates the report on the same route when applying dates and ignores the earlier request', async () => {
        const early = loadReport();
        const root = harness.routeNativeElement!;
        const start = root.querySelector<HTMLInputElement>('#analytics-from')!;
        start.value = '2026-01-03';
        start.dispatchEvent(new Event('input'));
        root.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        await harness.fixture.whenStable();
        expect(early.cancelled).toBeTrue();
        expect(router.url).toBe('/admin?section=analytics&from=2026-01-03&to=2026-01-07');
        const request = loadReport();
        expect(request.request.params.get('from')).toBe('2026-01-03');
        request.flush({ ...report, from: '2026-01-03' });
        harness.detectChanges();
        expect(root.querySelector('.comparison')?.textContent).toContain('29.12.2025 – 02.01.2026');
    });
});
