import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AnalyticsPeriod } from '../utils/analytics-period';
import { SKIP_GLOBAL_LOADER } from '../interceptors/loader.interceptor';

export interface AnalyticsMetrics {
    orders: number;
    completed: number;
    cancelled: number;
    salesCents: number;
    deliveryCents: number;
    averageCents: number;
    visits: number;
    converted: number;
    repeatCustomers: number;
    customers: number;
}

export interface AnalyticsFunnel {
    device: 'all' | 'mobile' | 'desktop';
    visits: number;
    productViews: number;
    cartAdds: number;
    checkoutStarts: number;
    orders: number;
    smsRequested: number;
    productToCart: number;
    cartToCheckout: number;
    checkoutToOrder: number;
    smsVerified: number;
    smsResent: number;
    smsAlreadyVerified: number;
    deliveryOutside: number;
    deliveryRecovered: number;
    paymentRedirect: number;
    paymentPaid: number;
    paymentFailed: number;
}

export interface AnalyticsTableRow {
    label: string;
    context?: string;
    count?: number;
    views?: number;
    clicks?: number;
    carts?: number;
    orders?: number;
    units?: number;
    amountCents?: number | null;
    discountCents?: number | null;
}

export interface AnalyticsReport extends AnalyticsPeriod {
    trackingSince: string | null;
    current: AnalyticsMetrics;
    previous: AnalyticsMetrics;
    daily: (AnalyticsMetrics & { date: string })[];
    funnel: AnalyticsFunnel[];
    tables: Partial<Record<string, AnalyticsTableRow[]>>;
    activity?: {
        pages: { label: string; count: number }[];
        clicks: { label: string; count: number }[];
        daily?: { date: string; views: number; clicks: number }[];
        recordedSince?: string | null;
    };
}

@Injectable({ providedIn: 'root' })
export class AdminAnalyticsService {
    private readonly http = inject(HttpClient);

    report({ from, to }: AnalyticsPeriod): Observable<AnalyticsReport> {
        return this.http.get<AnalyticsReport>(`${environment.server_url}/analytics/report`, {
            params: { from, to },
            context: new HttpContext().set(SKIP_GLOBAL_LOADER, true),
            timeout: 20_000,
        });
    }
}
