import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { analyticsCheckoutInterceptor } from '../interceptors/analytics-checkout.interceptor';
import { AnalyticsService } from './analytics.service';

describe('storefront analytics', () => {
    const consentKey = 'skviderm.analytics.consent';
    const visitKey = 'skviderm.analytics.visit';
    const productId = 'c0fa4023-265d-4714-9463-c39ea7931a0b';
    let analytics: AnalyticsService;
    let send: jasmine.Spy<typeof fetch>;

    beforeEach(() => {
        localStorage.removeItem(consentKey);
        sessionStorage.removeItem(visitKey);
        send = spyOn(window, 'fetch').and.resolveTo(new Response(null, { status: 204 }));
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withInterceptors([analyticsCheckoutInterceptor])), provideHttpClientTesting()],
        });
        analytics = TestBed.inject(AnalyticsService);
    });

    afterEach(() => {
        TestBed.inject(HttpTestingController).verify();
        localStorage.removeItem(consentKey);
        sessionStorage.removeItem(visitKey);
    });

    for (const choice of [null, false, true]) {
        it(`counts public page views and clicks independently of consent (${choice})`, fakeAsync(() => {
            const originalUrl = location.href;
            try {
                history.replaceState(null, '', `/product/${productId}?private=value#details`);
                if (choice !== null) analytics.setConsent(choice);
                analytics.pageOpened();
                history.replaceState(null, '', `/product/${productId}?filter=brand`);
                analytics.pageOpened();
                analytics.trackProduct('price_reveal', { id: productId });
                analytics.track({ kind: 'content_click', context: 'banner', entityId: productId });
                history.replaceState(null, '', '/guest-order/private-order');
                analytics.pageOpened();
                analytics.track({ kind: 'checkout_start' });
                analytics.trackProduct('price_reveal', { id: productId });
                tick(5000);

                const activity = send.calls.allArgs().filter(([url]) => url === environment.server_url + '/analytics/activity');
                expect(activity.length).toBe(1);
                const options = activity[0]?.[1];
                expect(options?.credentials).toBe('omit');
                expect(options?.referrerPolicy).toBe('strict-origin');
                expect(JSON.parse(String(options?.body))).toEqual({ 'page.product': 1, 'click.price': 1, 'click.banner': 1 });
                if (choice !== true) {
                    expect(send.calls.allArgs().map(([url]) => url)).toEqual([environment.server_url + '/analytics/activity']);
                    expect(analytics.checkoutVisitId()).toBeUndefined();
                    expect(sessionStorage.getItem(visitKey)).toBeNull();
                }
            } finally {
                history.replaceState(null, '', originalUrl);
            }
        }));
    }

    it('sends and stores nothing before consent, then sends a visit ahead of its first product event', fakeAsync(() => {
        analytics.start();
        analytics.track({ kind: 'product_view', context: 'product', entityId: productId });
        tick(5000);
        expect(send).not.toHaveBeenCalled();
        expect(sessionStorage.getItem(visitKey)).toBeNull();

        analytics.setConsent(true);
        analytics.track({ kind: 'product_view', context: 'product', entityId: productId });
        tick(1000);

        const [url, options] = send.calls.mostRecent().args;
        expect(url).toBe(environment.server_url + '/analytics/events');
        expect(options?.credentials).toBe('omit');
        const { visitId, events } = JSON.parse(String(options?.body));
        expect(events).toEqual([
            jasmine.objectContaining({ id: visitId, kind: 'visit' }),
            jasmine.objectContaining({ kind: 'product_view', context: 'product', entityId: productId }),
        ]);
    }));

    it('resends an unsuccessful batch with the same event IDs', fakeAsync(() => {
        send.and.resolveTo(new Response(null, { status: 503 }));
        analytics.setConsent(true);
        analytics.track({ kind: 'checkout_start' });
        tick(250);
        expect(send).toHaveBeenCalledTimes(1);
        send.and.resolveTo(new Response(null, { status: 204 }));
        tick(5000);

        expect(send).toHaveBeenCalledTimes(2);
        expect(send.calls.argsFor(1)[1]?.body).toBe(send.calls.argsFor(0)[1]?.body);
    }));

    it('cancels the request and its retries when consent is revoked', fakeAsync(() => {
        send.and.returnValue(new Promise(() => undefined));
        analytics.setConsent(true);
        tick(250);
        const signal = send.calls.mostRecent().args[1]?.signal;
        expect(signal?.aborted).toBeFalse();
        analytics.setConsent(false);
        analytics.track({ kind: 'checkout_start' });
        tick(10000);
        expect(signal?.aborted).toBeTrue();
        expect(send).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem(visitKey)).toBeNull();
    }));

    it('starts a new visit after thirty minutes without activity', fakeAsync(() => {
        let now = Date.now();
        spyOn(Date, 'now').and.callFake(() => now);
        analytics.setConsent(true);
        tick(250);
        const first = JSON.parse(String(send.calls.mostRecent().args[1]?.body));

        now += 29 * 60 * 1000;
        analytics.track({ kind: 'checkout_start' });
        tick(250);
        const active = JSON.parse(String(send.calls.mostRecent().args[1]?.body));
        expect(active.visitId).toBe(first.visitId);
        expect(active.events.map(({ kind }: { kind: string }) => kind)).toEqual(['checkout_start']);

        now += 30 * 60 * 1000;
        analytics.track({ kind: 'checkout_start' });
        tick(250);
        const renewed = JSON.parse(String(send.calls.mostRecent().args[1]?.body));
        expect(renewed.visitId).not.toBe(first.visitId);
        expect(renewed.events.map(({ kind }: { kind: string }) => kind)).toEqual(['visit', 'checkout_start']);
    }));

    it('sends an allowlisted source and falls back without including an invalid campaign or a search query', fakeAsync(() => {
        const originalUrl = location.href;
        try {
            history.replaceState(null, '', '?utm_source=instagram&utm_campaign=private%40example.invalid');
            analytics.setConsent(true);
            const event = { kind: 'search_results', context: 'empty', query: 'private@example.invalid' } as const;
            analytics.track(event);
            tick(250);

            const [, options] = send.calls.mostRecent().args;
            const { events } = JSON.parse(String(options?.body));
            expect(events[0].source).toBe('instagram');
            expect(events[0].campaign).toBeUndefined();
            expect(events[1]).toEqual(jasmine.objectContaining({ kind: 'search_results', context: 'empty' }));
            expect(options?.body).not.toContain('private');
            expect(options?.referrerPolicy).toBe('origin');
        } finally {
            history.replaceState(null, '', originalUrl);
        }
    }));

    it('uses a consented in-memory visit if browser storage is unavailable', fakeAsync(() => {
        const storage = window.sessionStorage;
        const unavailable = spyOnProperty(window, 'sessionStorage', 'get').and.throwError('Storage unavailable');
        try {
            analytics.setConsent(true);
            analytics.track({ kind: 'checkout_start' });
            tick(250);
            const { visitId, events } = JSON.parse(String(send.calls.mostRecent().args[1]?.body));
            expect(visitId).toBe(events[0].id);
            expect(events[1].kind).toBe('checkout_start');
        } finally {
            unavailable.and.returnValue(storage);
        }
    }));

    it('adds the visit header only to the two consented POST checkout requests', fakeAsync(() => {
        const http = TestBed.inject(HttpTestingController);
        const client = TestBed.inject(HttpClient);
        const url = environment.server_url + '/checkout';
        client.post(url, {}).subscribe();
        const anonymous = http.expectOne({ method: 'POST', url });
        expect(anonymous.request.headers.has('X-Analytics-Visit')).toBeFalse();
        anonymous.flush({});

        analytics.setConsent(true);
        for (const checkout of [url, url + '/guest']) {
            client.post(checkout, {}).subscribe();
            const request = http.expectOne({ method: 'POST', url: checkout });
            expect(request.request.headers.get('X-Analytics-Visit')).toMatch(/^[a-f0-9-]{36}$/);
            request.flush({});
        }
        for (const checkout of [url + '/cart/quote', url + '/guest/session', 'https://other.invalid/api/checkout']) {
            client.post(checkout, {}).subscribe();
            const request = http.expectOne({ method: 'POST', url: checkout });
            expect(request.request.headers.has('X-Analytics-Visit')).toBeFalse();
            request.flush({});
        }
        client.get(url).subscribe();
        const read = http.expectOne({ method: 'GET', url });
        expect(read.request.headers.has('X-Analytics-Visit')).toBeFalse();
        read.flush({});
        tick(1000);
    }));
});
