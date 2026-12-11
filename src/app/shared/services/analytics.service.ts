import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, NgZone, OnDestroy, PLATFORM_ID, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { StorefrontActivityService } from './storefront-activity.service';

type ContentContext = 'banner' | 'article' | 'collection' | 'bundle_tab' | 'bundle_product';
type ProductKind = 'product_view' | 'price_reveal' | 'cart_add';
interface ProductEvent {
    kind: ProductKind;
    entityId: string;
    context: 'product' | 'bundle';
}
interface ContentEvent {
    kind: 'content_view' | 'content_click';
    context: ContentContext;
    entityId?: string;
}
type Source = 'direct' | 'instagram' | 'search' | 'referral' | 'campaign' | 'telegram' | 'other';
interface VisitEvent {
    kind: 'visit';
    source: Source;
    campaign?: string;
    device: 'mobile' | 'desktop';
}
type Event =
    | ProductEvent
    | ContentEvent
    | { kind: 'search_results'; context: 'empty' | 'found' }
    | { kind: 'filter_used'; context: 'brand' | 'category' | 'price' | 'other' }
    | { kind: 'delivery_selected'; context: 'store_courier' | 'europost' | 'europost_courier' | 'pickup' }
    | {
          kind:
              | 'checkout_start'
              | 'sms_requested'
              | 'sms_verified'
              | 'sms_resent'
              | 'sms_already_verified'
              | 'delivery_outside'
              | 'delivery_recovered'
              | 'payment_redirect';
      };

export type AnalyticsImpression = (ProductEvent & { kind: 'product_view' }) | (ContentEvent & { kind: 'content_view' });
type StoredEvent = (Event | VisitEvent) & { id: string };
interface StoredVisit {
    id: string;
    startedAt: number;
    lastActivity: number;
}
interface Visit extends StoredVisit {
    metadata: VisitEvent;
    registered: boolean;
    queue: StoredEvent[];
}
interface Batch {
    events: StoredEvent[];
    count: number;
    attempts: number;
}

const consentKey = 'skviderm.analytics.consent';
const visitKey = 'skviderm.analytics.visit';
const inactivityMs = 30 * 60 * 1000;
const maxVisitMs = 24 * 60 * 60 * 1000;
const maxBatch = 24;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const nilUuid = '00000000-0000-0000-0000-000000000000';

@Injectable({ providedIn: 'root' })
export class AnalyticsService implements OnDestroy {
    private readonly document = inject(DOCUMENT);
    private readonly browser = isPlatformBrowser(inject(PLATFORM_ID)) ? this.document.defaultView : null;
    private readonly zone = inject(NgZone);
    private readonly activity = inject(StorefrontActivityService);
    private readonly choice = signal<boolean | null>(null);
    readonly consent = this.choice.asReadonly();
    private started = false;
    private visit?: Visit;
    private timer?: number;
    private flight?: AbortController;
    private navigationFlight?: AbortController;
    private batch?: Batch;

    start(): void {
        if (!this.browser || this.started) return;
        this.started = true;
        const saved = this.readStorage('localStorage', consentKey);
        this.applyConsent(saved === 'yes' ? true : saved === 'no' ? false : null);
        this.zone.runOutsideAngular(() => {
            this.browser?.addEventListener('storage', this.onStorage);
            this.browser?.addEventListener('pagehide', this.onPageHide);
        });
    }

    setConsent(enabled: boolean): void {
        if (!this.browser) return;
        this.start();
        this.writeStorage('localStorage', consentKey, enabled ? 'yes' : 'no');
        this.applyConsent(enabled);
    }

    track(event: Event): void {
        const { kind } = event;
        const entityId = 'entityId' in event ? event.entityId : undefined;
        if (entityId !== undefined && (!uuid.test(entityId) || entityId === nilUuid)) return;
        if (kind === 'price_reveal') this.activity.click('price');
        if (kind === 'cart_add') this.activity.click('cart_add');
        if (kind === 'content_click') this.activity.click(event.context);
        const visit = this.activeVisit();
        if (!visit || visit.queue.length >= maxBatch * 4) return;
        const id = this.browser?.crypto?.randomUUID?.();
        if (!id) return;
        const context = 'context' in event ? event.context : undefined;
        visit.queue.push({ kind, entityId, context, id } as StoredEvent);
        this.schedule();
    }

    trackProduct(kind: ProductKind, product: { id: string; isManagedBundle?: boolean }): void {
        this.track({ kind, entityId: product.id, context: product.isManagedBundle ? 'bundle' : 'product' });
    }

    pageOpened(): void {
        this.activity.pageOpened();
        this.scheduleVisit();
    }

    private scheduleVisit(): void {
        const visit = this.activeVisit();
        if (visit && !visit.registered) this.schedule();
    }

    checkoutVisitId(): string | undefined {
        const visit = this.activeVisit();
        if (visit && !visit.registered && !this.batch) this.flush();
        return visit?.id;
    }

    flushBeforeNavigation(): void {
        this.onPageHide();
    }

    ngOnDestroy(): void {
        this.browser?.removeEventListener('storage', this.onStorage);
        this.browser?.removeEventListener('pagehide', this.onPageHide);
        this.clearVisit();
    }

    private readonly onStorage = ({ key, newValue }: StorageEvent): void => {
        if (key === consentKey || key === null) {
            this.zone.run(() => this.applyConsent(newValue === 'yes' ? true : newValue === 'no' ? false : null));
        }
    };

    private readonly onPageHide = (): void => {
        const visit = this.visit;
        if (!visit || !this.consent()) return;
        if (!this.flight) {
            this.flush();
        } else if (!this.navigationFlight && visit.queue.length > (this.batch?.count ?? 0)) {
            // Resend the prefix with the same IDs so the last actions can survive navigation.
            const flight = (this.navigationFlight = new AbortController());
            void this.send(visit.id, this.events(visit), flight.signal)
                .catch(() => undefined)
                .finally(() => {
                    if (this.navigationFlight === flight) this.navigationFlight = undefined;
                });
        }
    };

    private applyConsent(enabled: boolean | null): void {
        this.choice.set(enabled);
        if (!enabled) {
            this.clearVisit();
            this.writeStorage('sessionStorage', visitKey, null);
        } else {
            this.scheduleVisit();
        }
    }

    private clearVisit(): void {
        this.browser?.clearTimeout(this.timer);
        this.timer = undefined;
        this.flight?.abort();
        this.flight = undefined;
        this.navigationFlight?.abort();
        this.navigationFlight = undefined;
        this.batch = undefined;
        this.visit = undefined;
    }

    private activeVisit(): Visit | undefined {
        if (!this.browser || !this.consent() || /^\/(?:admin|maintenance)(?:\/|$)/.test(this.browser.location.pathname)) return;
        const now = Date.now();
        if (!this.visit || this.expired(this.visit, now)) {
            this.clearVisit();
            const saved = this.readVisit();
            const existing = saved && !this.expired(saved, now) ? saved : undefined;
            const id = existing?.id ?? this.browser.crypto?.randomUUID?.();
            if (!id) return;
            this.visit = {
                id,
                startedAt: existing?.startedAt ?? now,
                lastActivity: now,
                metadata: this.visitMetadata(),
                registered: false,
                queue: [],
            };
        }
        const { id, startedAt } = this.visit;
        this.visit.lastActivity = now;
        this.writeStorage('sessionStorage', visitKey, JSON.stringify({ id, startedAt, lastActivity: now }));
        return this.visit;
    }

    private expired(visit: StoredVisit, now: number): boolean {
        return now - visit.lastActivity >= inactivityMs || now - visit.startedAt >= maxVisitMs;
    }

    private visitMetadata(): VisitEvent {
        const browser = this.browser!;
        const params = new URLSearchParams(browser.location.search);
        const tag = params.get('utm_campaign') ?? '';
        const campaign = /^[a-z][a-z0-9_-]{0,47}$/.test(tag) ? tag : undefined;
        const source = this.visitSource(params.get('utm_source')?.toLowerCase(), campaign);
        const mobile =
            browser.matchMedia?.('(max-width: 767px)').matches || /Android|iPhone|iPad|Mobile/i.test(browser.navigator.userAgent);
        return { kind: 'visit', source, campaign, device: mobile ? 'mobile' : 'desktop' };
    }

    private visitSource(tag?: string, campaign?: string): Source {
        if (tag === 'instagram' || tag === 'telegram') return tag;
        if (tag && ['google', 'yandex', 'bing', 'duckduckgo'].includes(tag)) return 'search';
        if (campaign) return 'campaign';
        if (tag) return 'other';
        if (!this.document.referrer) return 'direct';
        try {
            const referrer = new URL(this.document.referrer);
            if (referrer.origin === this.browser?.location.origin) return 'direct';
            if (/(^|\.)instagram\.com$/i.test(referrer.hostname)) return 'instagram';
            if (/(^|\.)(t\.me|telegram\.me|telegram\.org)$/i.test(referrer.hostname)) return 'telegram';
            if (/(^|\.)(google\.[a-z.]+|yandex\.[a-z.]+|ya\.ru|bing\.com|duckduckgo\.com)$/i.test(referrer.hostname)) return 'search';
        } catch {
            return 'other';
        }
        return 'referral';
    }

    private schedule(delay = 100): void {
        if (!this.browser || this.timer !== undefined || this.flight) return;
        this.zone.runOutsideAngular(() => {
            this.timer = this.browser?.setTimeout(() => this.flush(), delay);
        });
    }

    private events(visit: Visit): StoredEvent[] {
        return visit.registered
            ? visit.queue.slice(0, maxBatch)
            : [{ ...visit.metadata, id: visit.id }, ...visit.queue.slice(0, maxBatch - 1)];
    }

    private flush(): void {
        const browser = this.browser;
        const visit = this.visit;
        if (!browser || !visit || !this.consent() || this.flight || (visit.registered && !visit.queue.length)) return;
        browser.clearTimeout(this.timer);
        this.timer = undefined;
        if (!this.batch) {
            const events = this.events(visit);
            this.batch = { events, count: events.length - Number(!visit.registered), attempts: 0 };
        }
        const batch = this.batch;
        batch.attempts++;
        const flight = (this.flight = new AbortController());
        this.zone.runOutsideAngular(() => {
            const timeout = browser.setTimeout(() => flight.abort(), 5000);
            void this.send(visit.id, batch.events, flight.signal)
                .then(response => this.finishBatch(flight, visit, batch, response.ok, response.status >= 500 || response.status === 429))
                .catch(() => this.finishBatch(flight, visit, batch, false, true))
                .finally(() => browser.clearTimeout(timeout));
        });
    }

    private finishBatch(flight: AbortController, visit: Visit, batch: Batch, success: boolean, retryable: boolean): void {
        if (flight !== this.flight) return;
        this.flight = undefined;
        if (!success && retryable && batch.attempts < 3) {
            this.schedule(batch.attempts * 1000);
            return;
        }
        if (success) visit.registered = true;
        visit.queue.splice(0, batch.count);
        this.batch = undefined;
        if (visit.queue.length) this.schedule();
    }

    private async send(visitId: string, events: StoredEvent[], signal: AbortSignal): Promise<Response> {
        return this.browser!.fetch(`${environment.server_url}/analytics/events`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ visitId, events }),
            credentials: 'omit',
            keepalive: true,
            referrerPolicy: 'origin',
            signal,
        });
    }

    private readVisit(): StoredVisit | undefined {
        const value = this.readStorage('sessionStorage', visitKey);
        if (!value) return;
        try {
            const visit = JSON.parse(value);
            if (
                typeof visit?.id === 'string' &&
                uuid.test(visit.id) &&
                visit.id !== nilUuid &&
                Number.isFinite(visit.startedAt) &&
                Number.isFinite(visit.lastActivity) &&
                visit.startedAt <= visit.lastActivity &&
                visit.lastActivity <= Date.now()
            ) {
                return visit;
            }
        } catch {
            return undefined;
        }
        return undefined;
    }

    private readStorage(storage: 'localStorage' | 'sessionStorage', key: string): string | null {
        try {
            return this.browser?.[storage].getItem(key) ?? null;
        } catch {
            return null;
        }
    }

    private writeStorage(storage: 'localStorage' | 'sessionStorage', key: string, value: string | null): void {
        try {
            if (value === null) this.browser?.[storage].removeItem(key);
            else this.browser?.[storage].setItem(key, value);
        } catch {
            // Consent and the visit still work in memory when storage is disabled.
        }
    }
}
