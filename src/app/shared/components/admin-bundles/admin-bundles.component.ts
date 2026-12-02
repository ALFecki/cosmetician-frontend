import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subscription, catchError, distinctUntilChanged, map, of, switchMap, timer } from 'rxjs';
import { BundleItem, ProductVariantModel } from '../../models/product.model';
import { AdminBundle, AdminBundleService } from '../../services/admin-bundle.service';
import { AdminPromotionService, PromotionProduct } from '../../services/admin-promotion.service';
import { ProductService } from '../../services/product.service';

@Component({
    selector: 'app-admin-bundles',
    imports: [ReactiveFormsModule],
    templateUrl: './admin-bundles.component.html',
    styleUrl: './admin-bundles.component.scss',
})
export class AdminBundlesComponent implements OnInit {
    private readonly api = inject(AdminBundleService);
    private readonly productSearchApi = inject(AdminPromotionService);
    private readonly productApi = inject(ProductService);
    private readonly destroyRef = inject(DestroyRef);
    readonly search = new FormControl('', { nonNullable: true });
    readonly maxItems = 30;

    bundles: AdminBundle[] = [];
    target: Pick<AdminBundle, 'productId' | 'title'> | null = null;
    details: { title: string; price: string; isActive: boolean } | null = null;
    items: BundleItem[] | null = null;
    matches: PromotionProduct[] | null = [];
    variantProductName = '';
    variants: ProductVariantModel[] = [];

    loadingList = false;
    loadingDetail = false;
    loadingVariants = false;
    listError = false;
    searchError = false;
    variantMessage = '';
    saveError = '';
    saved = false;
    saving = false;
    private dirty = false;
    private selectionRequest?: Subscription;

    ngOnInit(): void {
        this.search.valueChanges
            .pipe(
                map(query => query.trim()),
                distinctUntilChanged(),
                switchMap(query => {
                    this.clearVariants();
                    this.searchError = false;
                    if (!query) return of([]);
                    this.matches = null;
                    return timer(300).pipe(
                        switchMap(() => this.productSearchApi.products({ q: query })),
                        catchError(() => {
                            this.searchError = true;
                            return of([]);
                        }),
                    );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(matches => (this.matches = matches));
        this.loadList();
    }

    get hasPendingChanges(): boolean {
        return this.saving || this.dirty;
    }

    canLeave(): boolean {
        return !this.saving && (!this.dirty || window.confirm('Есть несохранённые изменения. Выйти без сохранения?'));
    }

    get canAdd(): boolean {
        return !!this.items && this.items.length < this.maxItems && !this.saving;
    }

    get canSave(): boolean {
        return (
            this.dirty &&
            !this.loadingList &&
            !this.saving &&
            !!this.items?.every(item => this.validQuantity(item.quantity) && (!!item.variantId || this.validName(item.name))) &&
            (!this.details || (this.validName(this.details.title) && this.priceCents > 0 && this.hasPaidItem))
        );
    }

    get priceCents(): number {
        const price = this.details?.price.trim() ?? '';
        if (!/^\d+(?:[.,]\d{1,2})?$/.test(price)) return 0;
        const cents = Math.round(Number(price.replace(',', '.')) * 100);
        return cents <= 100_000_000 ? cents : 0;
    }

    get hasPaidItem(): boolean {
        return this.items?.some(item => !!item.variantId && !item.isGift) ?? false;
    }

    validQuantity(quantity: number): boolean {
        return Number.isInteger(quantity) && quantity >= 1 && quantity <= 99;
    }

    validName(name: string): boolean {
        const trimmed = name.trim();
        return !!trimmed && [...trimmed].length <= 160;
    }

    loadList(): void {
        this.loadingList = true;
        this.listError = false;
        this.api
            .list()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: bundles => {
                    this.bundles = bundles;
                    this.loadingList = false;
                },
                error: () => {
                    this.listError = true;
                    this.loadingList = false;
                },
            });
    }

    create(): void {
        this.target = { productId: crypto.randomUUID(), title: '' };
        this.details = { title: '', price: '', isActive: true };
        this.items = [];
    }

    open(target: AdminBundle): void {
        this.search.reset();
        this.target = target;
        this.loadDetail();
    }

    loadDetail(): void {
        if (!this.target) return;
        this.loadingDetail = true;
        this.selectionRequest = this.api
            .get(this.target.productId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: bundle => {
                    this.showBundle(bundle);
                    this.loadingDetail = false;
                },
                error: () => (this.loadingDetail = false),
            });
    }

    private showBundle(bundle: AdminBundle): void {
        this.target = bundle;
        this.items = bundle.items.map(item => ({ ...item }));
        this.details =
            bundle.priceCents === undefined
                ? null
                : {
                      title: bundle.title,
                      price: (bundle.priceCents / 100).toFixed(2),
                      isActive: bundle.isActive ?? true,
                  };
    }

    close(): void {
        if (!this.canLeave()) return;
        this.clearVariants();
        this.search.reset();
        this.target = null;
        this.details = null;
        this.items = null;
        this.dirty = false;
        this.saved = false;
        this.saveError = '';
        this.loadingDetail = false;
    }

    productTitle(product: PromotionProduct): string {
        return product.fullTitle || product.title;
    }

    canUseComponent(productId: string): boolean {
        return this.target?.productId !== productId && !this.bundles.some(bundle => bundle.productId === productId);
    }

    choose(product: PromotionProduct): void {
        if (!this.canAdd || !this.canUseComponent(product.id)) return;
        this.clearVariants();
        this.loadingVariants = true;
        this.selectionRequest = this.productApi
            .getById(product.id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ data }) => {
                    this.loadingVariants = false;
                    if (data.isManagedBundle || data.bundleItems?.length) {
                        this.variantMessage = 'Выберите отдельный товар для состава.';
                        return;
                    }
                    this.variantProductName = data.fullTitle || data.title;
                    this.variants = data.isDeleted ? [] : data.variants.filter(variant => !variant.isDeleted);
                    if (!this.variants.length) this.variantMessage = 'У товара нет доступных объёмов.';
                },
                error: () => {
                    this.loadingVariants = false;
                    this.variantMessage = 'Не удалось загрузить варианты. Выберите товар ещё раз.';
                },
            });
    }

    private clearVariants(): void {
        this.selectionRequest?.unsubscribe();
        this.loadingVariants = false;
        this.variantMessage = '';
        this.variants = [];
    }

    addVariant(variant: ProductVariantModel): void {
        if (!this.canAdd) return;
        this.items?.push({
            variantId: variant.id,
            name: this.variantProductName,
            volume: variant.volume,
            quantity: 1,
            isGift: false,
        });
        this.search.reset();
        this.markDirty();
    }

    addManual(): void {
        if (!this.canAdd) return;
        this.items?.push({ name: '', quantity: 1, isGift: true });
        this.markDirty();
    }

    remove(index: number): void {
        this.items?.splice(index, 1);
        this.markDirty();
    }

    markDirty(): void {
        this.dirty = true;
        this.saved = false;
        this.saveError = '';
    }

    save(): void {
        if (!this.canSave || !this.target || !this.items) return;
        const items = this.items.map(({ variantId, name, quantity, isGift }) =>
            variantId ? { variantId, quantity, isGift } : { name: name.trim(), quantity, isGift },
        );
        const input = this.details
            ? { title: this.details.title.trim(), priceCents: this.priceCents, isActive: this.details.isActive, items }
            : { items };
        this.clearVariants();
        this.search.reset();
        this.saving = true;
        this.saveError = '';
        this.api
            .save(this.target.productId, input)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: bundle => {
                    const exists = this.bundles.some(saved => saved.productId === bundle.productId);
                    if (!bundle.items.length) {
                        this.bundles = this.bundles.filter(saved => saved.productId !== bundle.productId);
                    } else if (exists) {
                        this.bundles = this.bundles.map(saved => (saved.productId === bundle.productId ? bundle : saved));
                    } else {
                        this.bundles = [bundle, ...this.bundles];
                    }
                    this.showBundle(bundle);
                    this.dirty = false;
                    this.saving = false;
                    this.saved = true;
                },
                error: (error: HttpErrorResponse) => {
                    this.saving = false;
                    const message =
                        (error.status === 400 || error.status === 409) && typeof error.error === 'string' ? error.error.trim() : '';
                    this.saveError = message || 'Не удалось сохранить набор. Попробуйте ещё раз.';
                },
            });
    }
}
