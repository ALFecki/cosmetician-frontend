import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';

import { HTTP_INTERCEPTORS, provideHttpClient, withFetch, withInterceptors, withInterceptorsFromDi } from '@angular/common/http';
import { provideClientHydration } from '@angular/platform-browser';
import { NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { SsrCookieService } from 'ngx-cookie-service-ssr';
import { routes } from './app.routes';
import { analyticsCheckoutInterceptor } from './shared/interceptors/analytics-checkout.interceptor';
import { loaderInterceptor } from './shared/interceptors/loader.interceptor';
import { AuthInterceptor } from './shared/utils/auth.interceptor';

export const appConfig: ApplicationConfig = {
    providers: [
        provideZoneChangeDetection({ eventCoalescing: true }),
        provideRouter(routes),
        provideClientHydration(),
        provideHttpClient(withInterceptorsFromDi(), withInterceptors([loaderInterceptor, analyticsCheckoutInterceptor]), withFetch()),
        {
            provide: HTTP_INTERCEPTORS,
            useClass: AuthInterceptor,
            multi: true,
        },
        NgbModule,
        SsrCookieService,
    ],
};
