import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { inject, Injectable, NgZone, OnDestroy, PLATFORM_ID } from '@angular/core';
import { environment } from '../../../environments/environment';

const pages = new Map([
    ['', 'page.home'],
    ['products', 'page.products'],
    ['product', 'page.product'],
    ['bundles', 'page.bundles'],
    ['brand', 'page.brand'],
    ['category', 'page.category'],
    ['collections', 'page.collections'],
    ['articles', 'page.articles'],
    ['about', 'page.about'],
    ['delivery', 'page.delivery'],
    ['contacts', 'page.contacts'],
]);

type Click = 'price' | 'cart_add' | 'banner' | 'article' | 'collection' | 'bundle_tab' | 'bundle_product';
const maxCount = 100;
const apiBase = environment.production ? '/api' : environment.server_url;

function pageMetric(path: string): string | undefined {
    const [, section, item] = path.split('/');
    if (section === 'articles' && item) return 'page.article';
    return pages.get(section);
}

@Injectable({ providedIn: 'root' })
export class StorefrontActivityService implements OnDestroy {
    private readonly browser = isPlatformBrowser(inject(PLATFORM_ID)) ? inject(DOCUMENT).defaultView : null;
    private readonly zone = inject(NgZone);
    private readonly counts = new Map<string, number>();
    private lastPage?: string;
    private total = 0;
    private timer?: number;

    constructor() {
        this.zone.runOutsideAngular(() => this.browser?.addEventListener('pagehide', this.flush));
    }

    pageOpened(): void {
        if (!this.browser) return;
        const path = this.browser.location.pathname;
        const metric = pageMetric(path);
        if (metric && path !== this.lastPage) this.add(metric);
        this.lastPage = metric ? path : undefined;
    }

    click(action: Click): void {
        if (this.browser && pageMetric(this.browser.location.pathname)) this.add(`click.${action}`);
    }

    ngOnDestroy(): void {
        this.browser?.removeEventListener('pagehide', this.flush);
        this.browser?.clearTimeout(this.timer);
    }

    private add(metric: string): void {
        this.counts.set(metric, (this.counts.get(metric) ?? 0) + 1);
        this.total++;
        if (this.total >= maxCount) this.flush();
        if (this.total && this.timer === undefined) {
            this.timer = this.zone.runOutsideAngular(() => this.browser?.setTimeout(this.flush, 1000));
        }
    }

    private readonly flush = (): void => {
        this.browser?.clearTimeout(this.timer);
        this.timer = undefined;
        if (!this.browser || !this.total) return;
        const body = JSON.stringify(Object.fromEntries(this.counts));
        this.counts.clear();
        this.total = 0;
        this.zone.runOutsideAngular(() => {
            void this.browser
                ?.fetch(`${apiBase}/analytics/activity`, {
                    method: 'POST',
                    credentials: 'omit',
                    referrerPolicy: 'strict-origin',
                    keepalive: true,
                    headers: { 'Content-Type': 'application/json' },
                    body,
                })
                .catch(() => undefined);
        });
    };
}
