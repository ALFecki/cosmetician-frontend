import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AnalyticsService } from '../services/analytics.service';

const checkout = `${environment.server_url}/checkout`;

export const analyticsCheckoutInterceptor: HttpInterceptorFn = (request, next) => {
    if (request.method !== 'POST' || (request.urlWithParams !== checkout && request.urlWithParams !== checkout + '/guest')) {
        return next(request);
    }
    const visitId = inject(AnalyticsService).checkoutVisitId();
    return next(visitId ? request.clone({ setHeaders: { 'X-Analytics-Visit': visitId } }) : request);
};
