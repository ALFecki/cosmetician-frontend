import { CommonModule } from '@angular/common';
import {
    Component,
    DestroyRef,
    HostListener,
    inject,
    Input,
    OnChanges,
    OnDestroy,
    OnInit,
    SimpleChanges,
    TemplateRef,
    ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { NgbModal, NgbOffcanvas, NgbOffcanvasRef } from '@ng-bootstrap/ng-bootstrap';
import { catchError, map, Observable, of, Subscription } from 'rxjs';
import { IconsModule } from '../../base/icons/icons.module';
import { AnalyticsImpressionDirective } from '../../directives/analytics-impression.directive';
import { ProductModel } from '../../models/product.model';
import { FilterProductSchema } from '../../schemas/product.schema';
import { AnalyticsService } from '../../services/analytics.service';
import { AuthService } from '../../services/auth.service';
import { BrandService } from '../../services/brand.service';
import { CategoryService } from '../../services/category.service';
import { ProductScopeService } from '../../services/product_scope.service';
import { CartService } from '../../services/cart.service';
import { LoginModalService } from '../../services/login-modal.service';
import { ProductService } from '../../services/product.service';
import { getBundleComparison } from '../../utils/bundle.utils';
import { ImageUrlPipe } from '../../utils/image-url.pipe';
import { getVariantPriceInfo, PriceInfo } from '../../utils/promotion.utils';
import { PaginationComponent } from '../pagination/pagination.component';
import {
    CatalogChoiceField,
    CatalogChoices,
    catalogChoiceGroups,
    catalogFilterQuery,
    catalogFiltersFromUrl,
    catalogRanges,
    CatalogSort,
    catalogSorts,
} from '../product-filter/catalog-filters';
import { ProductFilterComponent } from '../product-filter/product-filter.component';
import { ProductModalComponent } from '../product-modal/product-modal.component';

@Component({
    selector: 'app-products',
    providers: [],
    imports: [
        CommonModule,
        FormsModule,
        PaginationComponent,
        ProductFilterComponent,
        ImageUrlPipe,
        IconsModule,
        RouterLink,
        AnalyticsImpressionDirective,
    ],
    templateUrl: './products.component.html',
    styleUrl: './products.component.scss',
})
export class ProductsComponent implements OnInit, OnChanges, OnDestroy {
    protected readonly analytics = inject(AnalyticsService);
    protected readonly getBundleComparison = getBundleComparison;

    products$!: Observable<ProductModel[]>;
    @Input() categoryId: string | undefined;
    @Input() brandId: string | undefined;
    @Input() curatedProducts?: ProductModel[];
    @Input() collectionId?: string;
    @Input() bundlesOnly = false;
    selectedProduct: ProductModel | null = null;
    protected readonly pageSizes = [12, 24, 48];
    itemsPerPage = this.pageSizes[0];
    currentPage = 1;
    totalItems$: Observable<number> = of(0);
    filterOptions: FilterProductSchema = {};
    sortBy: CatalogSort = 'title';
    protected choices: CatalogChoices = {};
    showFilters = false;
    @ViewChild('mobileFilters') private mobileFilters!: TemplateRef<unknown>;
    private readonly destroyRef = inject(DestroyRef);
    private filterPanel?: NgbOffcanvasRef;
    private reportedSearch?: string;
    private initialized = false;
    private productsRequest?: Subscription;
    private readonly brands = inject(BrandService);
    private readonly categories = inject(CategoryService);
    private readonly scopes = inject(ProductScopeService);
    private selectedVariants: Record<string, string> = {};
    private revealedPrices = new Set<string>();
    private priceTimeouts = new Map<string, NodeJS.Timeout>();

    constructor(
        private route: ActivatedRoute,
        private router: Router,
        private productService: ProductService,
        protected cartService: CartService,
        private modalService: NgbModal,
        private authService: AuthService,
        private loginModalService: LoginModalService,
        private offcanvasService: NgbOffcanvas,
    ) {}

    ngOnInit(): void {
        this.initialized = true;
        if (this.isCurated) {
            this.loadProducts();
            return;
        }
        if (!this.brandId) this.loadChoices('brandId', this.brands.getAll());
        if (!this.categoryId) this.loadChoices('categoryId', this.categories.getAll());
        this.loadChoices('productScopeId', this.scopes.getAll());
        this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => this.applyUrl(params));
    }

    ngOnChanges(changes: SimpleChanges): void {
        if (!this.initialized || (!changes['brandId'] && !changes['categoryId'] && !changes['curatedProducts'] && !changes['bundlesOnly']))
            return;
        if (this.isCurated) {
            this.loadProducts();
        } else {
            this.applyUrl(this.route.snapshot.queryParamMap);
        }
    }

    private applyUrl(params: ParamMap): void {
        const filters = catalogFiltersFromUrl(params);
        if (this.brandId) delete filters.brandId;
        if (this.categoryId) delete filters.categoryId;
        if (JSON.stringify(filters) !== JSON.stringify(this.filterOptions)) this.filterOptions = filters;
        const sort = params.get('sort');
        this.sortBy = sort && Object.hasOwn(catalogSorts, sort) ? (sort as CatalogSort) : 'title';
        this.currentPage = 1;
        this.loadProducts();
    }

    private loadChoices(field: CatalogChoiceField, request: Observable<{ data: { id: string; title: string }[] }>): void {
        request
            .pipe(
                map(response => [...response.data].sort((a, b) => a.title.localeCompare(b.title, 'ru'))),
                catchError(() => of([])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(choices => (this.choices = { ...this.choices, [field]: choices }));
    }

    isPriceRevealed(productId: string): boolean {
        return this.revealedPrices.has(productId);
    }

    revealPrice(product: ProductModel): void {
        this.analytics.trackProduct('price_reveal', product);
        const productId = product.id;
        this.revealedPrices.add(productId);

        if (this.priceTimeouts.has(productId)) {
            clearTimeout(this.priceTimeouts.get(productId));
        }

        const timeout = setTimeout(() => {
            const priceElement = document.querySelector(`[data-product-id="${productId}"] .price-revealed`);
            if (priceElement) {
                priceElement.classList.remove('animate-reveal');
                priceElement.classList.add('animate-hide');

                setTimeout(() => {
                    this.revealedPrices.delete(productId);
                    this.priceTimeouts.delete(productId);
                }, 400);
            } else {
                this.revealedPrices.delete(productId);
                this.priceTimeouts.delete(productId);
            }
        }, 5000);

        this.priceTimeouts.set(productId, timeout);
    }

    ngOnDestroy(): void {
        this.filterPanel?.dismiss();
        this.productsRequest?.unsubscribe();
        this.priceTimeouts.forEach(timeout => {
            clearTimeout(timeout);
        });
        this.priceTimeouts.clear();
    }

    private scrollToTop(): void {
        window.scrollTo({
            top: 0,
            behavior: 'smooth',
        });

        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
    }

    resetFilters(): void {
        this.onFilterChange({});
        this.scrollToTop();
    }

    loadProducts(): void {
        this.productsRequest?.unsubscribe();
        if (this.curatedProducts !== undefined) {
            this.setProducts(this.curatedProducts);
            return;
        }
        this.productsRequest = this.productService
            .getAll({
                ...this.filterOptions,
                brandId: this.brandId ? [this.brandId] : this.filterOptions.brandId,
                categoryId: this.categoryId ? [this.categoryId] : this.filterOptions.categoryId,
                hasBundle: this.bundlesOnly || undefined,
                page: this.currentPage,
                limit: this.itemsPerPage,
                sort: catalogSorts[this.sortBy],
            })
            .subscribe(data => {
                if (this.filterOptions.title && this.filterOptions.title !== this.reportedSearch) {
                    this.analytics.track({ kind: 'search_results', context: data.length ? 'found' : 'empty' });
                }
                this.reportedSearch = this.filterOptions.title;
                this.setProducts(data.data);
                this.totalItems$ = of(data.length);
            });
    }

    get isCurated(): boolean {
        return this.curatedProducts !== undefined;
    }

    private setProducts(products: ProductModel[]): void {
        this.selectedVariants = {};
        this.products$ = of(
            products.map(product => {
                const variants = product.variants.filter(variant => !variant.isDeleted);
                if (variants.length) this.selectedVariants[product.id] = variants[0].id;
                return { ...product, variants };
            }),
        );
    }

    toggleFilters(): void {
        if (this.filterPanel) {
            this.filterPanel.close();
            return;
        }
        this.showFilters = true;
        this.filterPanel = this.offcanvasService.open(this.mobileFilters, {
            position: 'start',
            panelClass: 'storefront-filter-panel',
            ariaLabelledBy: 'mobile-filter-title',
            backdrop: true,
            keyboard: true,
            scroll: false,
            animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : undefined,
        });
        this.filterPanel.hidden.subscribe(() => {
            this.showFilters = false;
            this.filterPanel = undefined;
        });
    }

    @HostListener('window:resize')
    closeFiltersOnDesktop(): void {
        if (window.innerWidth > 700) this.filterPanel?.close();
    }

    protected get activeFilters(): { label: string; remove: FilterProductSchema }[] {
        const chips: { label: string; remove: FilterProductSchema }[] = [];
        const filters = this.filterOptions;
        if (filters.title) chips.push({ label: filters.title, remove: { title: undefined } });
        for (const { field, label } of catalogChoiceGroups) {
            const ids = filters[field] ?? [];
            for (const id of ids) {
                const option = this.choices[field]?.find(choice => choice.id === id);
                chips.push({ label: option?.title ?? label, remove: { [field]: ids.filter(value => value !== id) } });
            }
        }
        for (const { min, max, unit } of catalogRanges) {
            const lower = filters[min];
            const upper = filters[max];
            if (lower === undefined && upper === undefined) continue;
            const bounds = lower === undefined ? `до ${upper}` : upper === undefined ? `от ${lower}` : `${lower}–${upper}`;
            chips.push({ label: `${bounds} ${unit}`, remove: { [min]: undefined, [max]: undefined } });
        }
        if (filters.hasPromotion) chips.push({ label: 'По акции', remove: { hasPromotion: undefined } });
        return chips;
    }

    protected removeFilter(filter: FilterProductSchema): void {
        this.onFilterChange({ ...this.filterOptions, ...filter });
    }

    onSortChange(sort: CatalogSort): void {
        this.updateQuery({ sort: sort === 'title' ? null : sort });
    }

    onFilterChange(filters: FilterProductSchema): void {
        const previous = catalogFilterQuery(this.filterOptions);
        const next = catalogFilterQuery(filters);
        const groups = [
            ['brand', ['brand']],
            ['category', ['category']],
            ['price', ['minPrice', 'maxPrice']],
            ['other', ['scope', 'minVolume', 'maxVolume', 'promo']],
        ] as const;
        for (const [context, fields] of groups) {
            if (fields.some(field => JSON.stringify(previous[field]) !== JSON.stringify(next[field]))) {
                this.analytics.track({ kind: 'filter_used', context });
            }
        }
        this.updateQuery(next);
        this.filterPanel?.close();
    }

    private updateQuery(queryParams: Params): void {
        void this.router.navigate([], { relativeTo: this.route, queryParams, queryParamsHandling: 'merge' });
    }

    onPageChange(page: number): void {
        this.currentPage = page;
        this.loadProducts();
        this.scrollToTop();
    }

    onItemsPerPageChange(itemsPerPage: number): void {
        this.itemsPerPage = itemsPerPage;
        this.currentPage = 1;
        console.log('Items per page changed:', itemsPerPage);
        this.loadProducts();
        this.scrollToTop();
    }

    openProductDetails(product: ProductModel) {
        this.trackCollectionClick();

        const isMobile = window.innerWidth < 768;

        if (isMobile) {
            this.router.navigate([`/product/${product.id}`]);
        } else {
            this.modalService.dismissAll();
            const activeModal = this.modalService.open(ProductModalComponent, {
                size: 'lg',
                centered: true,
                scrollable: true,
            });
            activeModal.componentInstance.selectedProduct = product;
            activeModal.componentInstance.selectedVariantId = this.getSelectedVariantId(product);
        }
    }

    openProductDetailsFromLink(event: MouseEvent, product: ProductModel): void {
        if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
            event.preventDefault();
            this.openProductDetails(product);
        } else {
            this.trackCollectionClick();
        }
    }

    private trackCollectionClick(): void {
        if (this.collectionId) this.analytics.track({ kind: 'content_click', context: 'collection', entityId: this.collectionId });
    }

    async addToCart(product: ProductModel | null) {
        if (product) {
            if (this.authService.phoneCheckoutEnabled || this.authService.isLoggedIn()) {
                await this.cartService.addProductToCart(this.selectedVariants[product.id]);
            } else {
                this.loginModalService.openLoginModal();
            }
        }
    }

    selectVariant(product: ProductModel, variantId: string): void {
        this.selectedVariants[product.id] = variantId;
    }

    getSelectedVariantId(product: ProductModel): string {
        return this.selectedVariants[product.id] || product.variants?.[0]?.id || '';
    }

    getSelectedVariant(product: ProductModel) {
        const selectedId = this.getSelectedVariantId(product);
        return product.variants?.find(v => v.id === selectedId) || product.variants?.[0];
    }

    getSelectedVariantVolume(product: ProductModel): number {
        const variant = this.getSelectedVariant(product);
        return variant?.volume || 0;
    }

    getMinPrice(product: ProductModel): number {
        if (!product.variants || product.variants.length === 0) {
            return 0;
        }
        return Math.min(...product.variants.map(variant => variant.price));
    }

    trackByProductId(index: number, product: ProductModel): string {
        return product.id;
    }

    onImageLoad(event: Event): void {
        const img = event.target as HTMLImageElement;
        const container = img.closest('.card-image-container');
        if (container) {
            container.classList.remove('loading');
        }
    }

    onImageError(event: Event): void {
        const img = event.target as HTMLImageElement;
        img.src = 'assets/images/placeholder-product.jpg';
        const container = img.closest('.card-image-container');
        if (container) {
            container.classList.remove('loading');
        }
    }

    getProductPriceInfo(product: ProductModel): PriceInfo {
        return getVariantPriceInfo(this.getSelectedVariant(product), product.promotions);
    }
}
