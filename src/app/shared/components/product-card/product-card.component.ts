import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnDestroy, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { catchError, distinctUntilChanged, filter, map, of, switchMap } from 'rxjs';
import { IconsModule } from '../../base/icons/icons.module';
import { AnalyticsImpressionDirective } from '../../directives/analytics-impression.directive';
import { ProductModel, ProductVariantModel } from '../../models/product.model';
import { PromotionModel } from '../../models/promotion.model';
import { AnalyticsService } from '../../services/analytics.service';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { LoginModalService } from '../../services/login-modal.service';
import { ProductService } from '../../services/product.service';
import { getBundleComparison } from '../../utils/bundle.utils';
import { StorefrontImageDirective } from '../../directives/storefront-image.directive';
import { ImageUrlPipe } from '../../utils/image-url.pipe';
import { getVariantPriceInfo, PriceInfo } from '../../utils/promotion.utils';
import { BundleComparisonComponent } from '../bundle-items/bundle-comparison.component';
import { BundleItemsComponent } from '../bundle-items/bundle-items.component';
import { ProductCarouselComponent } from '../product-carousel/product-carousel.component';
import { PromotionBadgeComponent } from '../promotion-badge/promotion-badge.component';

@Component({
    selector: 'app-product-card',
    imports: [
        CommonModule,
        RouterModule,
        ProductCarouselComponent,
        PromotionBadgeComponent,
        IconsModule,
        ImageUrlPipe,
        StorefrontImageDirective,
        BundleItemsComponent,
        BundleComparisonComponent,
        AnalyticsImpressionDirective,
    ],
    templateUrl: './product-card.component.html',
    styleUrl: './product-card.component.scss',
})
export class ProductCardComponent implements OnInit, OnDestroy {
    protected readonly analytics = inject(AnalyticsService);
    protected readonly getBundleComparison = getBundleComparison;
    private readonly destroyRef = inject(DestroyRef);

    product!: ProductModel;
    loading = true;
    error = '';
    selectedVariantId?: string;

    activeTab = 'desc';

    allCharacteristics: { label: string; value: string }[] = [];
    visibleCharacteristics: { label: string; value: string }[] = [];
    hiddenCharacteristics: { label: string; value: string }[] = [];
    showAllCharacteristics = false;
    isPriceRevealed = false;
    private priceTimeout: NodeJS.Timeout | null = null;

    constructor(
        private route: ActivatedRoute,
        private productService: ProductService,
        protected cartService: CartService,
        private authService: AuthService,
        private loginModalService: LoginModalService,
    ) {}

    ngOnInit() {
        this.route.paramMap
            .pipe(
                map(params => params.get('id')),
                filter(id => id !== null),
                distinctUntilChanged(),
                switchMap(id => {
                    this.loading = true;
                    this.error = '';
                    this.activeTab = 'desc';
                    this.showAllCharacteristics = false;
                    this.isPriceRevealed = false;
                    this.clearPriceTimeout();
                    return this.productService.getById(id).pipe(catchError(() => of(null)));
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(response => {
                this.loading = false;
                if (!response) {
                    this.error = 'Ошибка при загрузке продукта';
                    return;
                }
                const variants = response.data.variants.filter(variant => !variant.isDeleted);
                this.product = { ...response.data, variants };
                this.selectedVariantId = variants[0]?.id;
                this.prepareCharacteristics();
            });
    }

    selectVariant(variantId: string) {
        this.selectedVariantId = variantId;
        this.prepareCharacteristics();
    }

    getSelectedVariant() {
        if (!this.product?.variants) return null;
        return this.product.variants.find(v => v.id === this.selectedVariantId) || this.product.variants[0];
    }

    getSelectedVariantPriceInfo(): PriceInfo {
        return getVariantPriceInfo(this.getSelectedVariant(), this.product.promotions);
    }

    getVariantPriceInfo(variant: ProductVariantModel): PriceInfo {
        return getVariantPriceInfo(variant, this.product.promotions);
    }

    getBadgePromotions(price: PriceInfo): PromotionModel[] {
        if (!this.getSelectedVariant()?.promotionPrice) return this.product.promotions || [];
        if (this.product.isPriceHidden && !this.isPriceRevealed) return [];
        return price.activePromotion ? [price.activePromotion] : [];
    }

    getSelectedVariantVolume(): number {
        const variant = this.getSelectedVariant();
        return variant?.volume || 0;
    }

    prepareCharacteristics() {
        if (!this.product) return;
        const category = { label: 'Категория', value: this.product.categories?.map(category => category.title).join(', ') || '—' };
        const type = { label: 'Тип продукта', value: this.product.productType.title || '—' };
        const characteristics = this.product.isManagedBundle
            ? [category, type]
            : [
                  { label: 'Бренд', value: this.product.brand?.title || '—' },
                  category,
                  { label: 'Объем', value: this.getSelectedVariantVolume() + ' мл' },
                  { label: 'Страна', value: this.product.countries.map(country => country.name).join(', ') || '—' },
                  type,
                  { label: 'Назначение', value: this.product.productScopes?.map(scope => scope.title).join(', ') || '—' },
              ];
        this.allCharacteristics = characteristics.filter(c => c.value && c.value !== '—');
        this.visibleCharacteristics = this.allCharacteristics.slice(0, 4);
        this.hiddenCharacteristics = this.allCharacteristics.slice(4);
    }

    async addToCart() {
        if (this.authService.phoneCheckoutEnabled || this.authService.isLoggedIn()) {
            const variant = this.getSelectedVariant();
            if (variant) {
                await this.cartService.addProductToCart(variant.id);
            }
        } else {
            this.loginModalService.openLoginModal();
        }
    }

    revealPrice(): void {
        this.analytics.trackProduct('price_reveal', this.product);
        this.isPriceRevealed = true;
        this.clearPriceTimeout();

        this.priceTimeout = setTimeout(() => {
            const priceElement = document.querySelector('.h3.price-revealed');
            if (priceElement) {
                priceElement.classList.remove('animate-reveal');
                priceElement.classList.add('animate-hide');

                this.priceTimeout = setTimeout(() => {
                    this.isPriceRevealed = false;
                    this.priceTimeout = null;
                }, 400);
            } else {
                this.isPriceRevealed = false;
                this.priceTimeout = null;
            }
        }, 5000);
    }

    private clearPriceTimeout(): void {
        if (this.priceTimeout) {
            clearTimeout(this.priceTimeout);
        }
        this.priceTimeout = null;
    }

    ngOnDestroy(): void {
        this.clearPriceTimeout();
    }
}
