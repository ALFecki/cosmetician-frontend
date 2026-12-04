import { CommonModule } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, Input, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AnalyticsImpressionDirective } from '../../directives/analytics-impression.directive';
import { ProductModel, ProductVariantModel } from '../../models/product.model';
import { AnalyticsService } from '../../services/analytics.service';
import { ProductService } from '../../services/product.service';
import { getBundleComparison } from '../../utils/bundle.utils';
import { ImageUrlPipe } from '../../utils/image-url.pipe';
import { getVariantPriceInfo } from '../../utils/promotion.utils';

@Component({
    selector: 'app-product-carousel',
    templateUrl: './product-carousel.component.html',
    styleUrls: ['./product-carousel.component.scss'],
    imports: [CommonModule, ImageUrlPipe, RouterLink, AnalyticsImpressionDirective],
})
export class ProductCarouselComponent implements OnInit {
    protected readonly getBundleComparison = getBundleComparison;
    private readonly analytics = inject(AnalyticsService);
    private readonly destroyRef = inject(DestroyRef);

    @Input() featureBundles = false;
    products: ProductModel[] = [];
    loading = false;
    error: string | null = null;

    @ViewChild('productCarousel') productCarousel!: ElementRef;

    constructor(private productService: ProductService) {}

    ngOnInit(): void {
        this.loading = true;
        const bundles = this.featureBundles
            ? this.productService.getAll({ hasBundle: true, page: 1, limit: 30, sort: '-created_at' }).pipe(catchError(() => of(null)))
            : of(null);
        const regular = this.productService.getAll({ page: 1, limit: 30 }).pipe(
            catchError(error => {
                console.error('Error loading products:', error);
                return of(null);
            }),
        );
        forkJoin({ regular, bundles })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ regular, bundles }) => {
                const featured = this.visibleProducts(bundles?.data ?? [])
                    .filter(product => this.getBundleComparison(product, this.getLowestPricedVariant(product), false))
                    .slice(0, 3);
                const featuredIds = new Set(featured.map(product => product.id));
                const assorted = this.visibleProducts(regular?.data ?? [])
                    .filter(product => !featuredIds.has(product.id))
                    .sort(() => 0.5 - Math.random())
                    .slice(0, 10 - featured.length);
                this.products = [...featured, ...assorted];
                if (!regular && !this.products.length) this.error = 'Ошибка при загрузке товаров';
                this.loading = false;
            });
    }

    private visibleProducts(products: ProductModel[]): ProductModel[] {
        return products
            .filter(product => !product.isDeleted && !product.isPriceHidden)
            .map(product => ({ ...product, variants: product.variants.filter(variant => !variant.isDeleted) }))
            .filter(product => product.variants.length > 0);
    }

    scrollLeft(): void {
        if (this.productCarousel) {
            this.productCarousel.nativeElement.scrollBy({
                left: -320,
                behavior: 'smooth',
            });
        }
    }

    scrollRight(): void {
        if (this.productCarousel) {
            this.productCarousel.nativeElement.scrollBy({
                left: 320,
                behavior: 'smooth',
            });
        }
    }

    scrollToProduct(event: MouseEvent, product: ProductModel): void {
        if (product.isManagedBundle) this.analytics.track({ kind: 'content_click', context: 'bundle_product', entityId: product.id });
        if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    getLowestPricedVariant(product: ProductModel): ProductVariantModel {
        return product.variants.reduce((lowest, variant) =>
            this.getVariantPrice(product, variant) < this.getVariantPrice(product, lowest) ? variant : lowest,
        );
    }

    getVariantPrice(product: ProductModel, variant: ProductVariantModel): number {
        const price = getVariantPriceInfo(variant, product.promotions);
        return price.discountedPrice ?? price.originalPrice;
    }

    onImageLoad(event: Event): void {
        const img = event.target as HTMLImageElement;
        const container = img.closest('.img-container');
        if (container) {
            container.classList.remove('loading');
        }
    }

    onImageError(event: Event): void {
        const img = event.target as HTMLImageElement;
        img.src = 'assets/images/placeholder-product.jpg';
        const container = img.closest('.img-container');
        if (container) {
            container.classList.remove('loading');
        }
    }
}
