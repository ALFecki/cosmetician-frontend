import { AsyncPipe } from '@angular/common';
import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, combineLatest, distinctUntilChanged, map, Observable, of, startWith, Subject, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SingleResponse } from '../../shared/base/schemas/base_schema';
import { ProductsComponent } from '../../shared/components/products/products.component';
import { AnalyticsImpressionDirective } from '../../shared/directives/analytics-impression.directive';
import { SKIP_GLOBAL_LOADER } from '../../shared/interceptors/loader.interceptor';
import { ProductModel } from '../../shared/models/product.model';

interface ProductCollection {
    id?: string;
    slug: string;
    title: string;
    description: string;
    products: ProductModel[];
}

type CollectionPage = { kind: 'loading' | 'missing' | 'error' } | { kind: 'ready'; collection: ProductCollection };

@Component({
    selector: 'app-product-collection',
    imports: [AsyncPipe, RouterLink, ProductsComponent, AnalyticsImpressionDirective],
    templateUrl: './product-collection.component.html',
    styleUrl: './product-collection.component.scss',
})
export class ProductCollectionComponent {
    private readonly http = inject(HttpClient);
    private readonly route = inject(ActivatedRoute);
    private readonly retryRequested = new Subject<void>();

    readonly page$: Observable<CollectionPage> = combineLatest([
        this.route.paramMap.pipe(
            map(params => params.get('slug') ?? ''),
            distinctUntilChanged(),
        ),
        this.retryRequested.pipe(startWith(undefined)),
    ]).pipe(
        switchMap(([slug]) =>
            this.http
                .get<SingleResponse<ProductCollection>>(`${environment.server_url}/collections/${encodeURIComponent(slug)}`, {
                    context: new HttpContext().set(SKIP_GLOBAL_LOADER, true),
                    timeout: 5000,
                })
                .pipe(
                    map(response => {
                        if (response?.status !== 'success' || !response.data) throw new Error('Invalid collection response');
                        return { kind: 'ready', collection: response.data } as const;
                    }),
                    catchError((error: unknown) =>
                        of({ kind: error instanceof HttpErrorResponse && error.status === 404 ? 'missing' : 'error' } as const),
                    ),
                    startWith({ kind: 'loading' } as const),
                ),
        ),
    );

    retry(): void {
        this.retryRequested.next();
    }
}
