import { NgZone } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NgbModal, NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { filter, firstValueFrom, of, Subject } from 'rxjs';
import { ProductModel } from '../../models/product.model';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { LoginModalService } from '../../services/login-modal.service';
import { ProductService } from '../../services/product.service';
import { ProductCardComponent } from '../product-card/product-card.component';
import { ProductModalComponent } from './product-modal.component';

const dates = { createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-01') };
const variantFields = { productId: 'bundle', costPrice: 15, isDefault: false, isDeleted: false, ...dates };
const bundle: ProductModel = {
    id: 'bundle',
    title: 'Набор ухода',
    fullTitle: 'Набор для ежедневного ухода',
    description: 'Ежедневный уход за кожей',
    image: 'assets/images/products/no-image.png',
    brandId: 'brand',
    brand: { id: 'brand', title: 'Марка', description: '', ...dates },
    productScopeIds: [],
    productTypeId: 'care',
    categories: [],
    countries: [],
    productType: { id: 'care', title: 'Уход', description: '', ...dates },
    productScopes: [],
    promotions: [],
    promoCodes: [],
    isDeleted: false,
    ...dates,
    isPriceHidden: true,
    variants: [
        {
            ...variantFields,
            id: 'small',
            price: 42,
            volume: 30,
            promotionPrice: { finalCents: 3600, savingCents: 600, promotionId: 'offer' },
        },
        { ...variantFields, id: 'large', price: 47.99, volume: 60 },
        { ...variantFields, id: 'largest', price: 68, volume: 90 },
    ],
    bundleItems: [
        { variantId: 'cream', name: 'Крем', volume: 30, quantity: 2, isGift: false },
        { name: 'Косметичка', quantity: 1, isGift: true },
    ],
    bundleSeparatePriceCents: 4800,
};
const managedBundle = {
    ...bundle,
    isManagedBundle: true,
    isPriceHidden: false,
    brand: { ...bundle.brand, title: 'SkViDerm' },
    productType: { ...bundle.productType, title: 'Набор' },
    variants: [{ ...variantFields, id: 'offer', price: 412.4, volume: 0 }],
    bundleItems: [
        { variantId: 'cream-variant', productId: 'cream', name: 'Крем', volume: 30, quantity: 2, isGift: false },
        { variantId: 'serum-variant', productId: 'serum', name: 'Сыворотка', volume: 15, quantity: 1, isGift: true },
        { name: 'Косметичка', quantity: 1, isGift: true },
    ],
    bundleSeparatePriceCents: 51540,
};

describe('Rendered product bundles', () => {
    let routeProduct: ProductModel;
    let addProductToCart: jasmine.Spy;

    beforeEach(() => {
        routeProduct = bundle;
        addProductToCart = jasmine.createSpy('addProductToCart').and.resolveTo();
        TestBed.configureTestingModule({
            imports: [ProductCardComponent, ProductModalComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: bundle.id })) } },
                {
                    provide: ProductService,
                    useValue: {
                        getById: () => of({ data: { ...routeProduct } }),
                        getAll: () => of({ data: [], length: 0 }),
                    },
                },
                { provide: AuthService, useValue: { phoneCheckoutEnabled: true } },
                { provide: CartService, useValue: { addingVariantId: () => null, addProductToCart } },
                { provide: LoginModalService, useValue: {} },
            ],
        });
    });

    for (const [view, variantSelector] of [
        ['full route', '.variant-btn-detail'],
        ['quick view', '.variant-btn'],
    ] as const) {
        function render(product = bundle): ComponentFixture<ProductCardComponent | ProductModalComponent> {
            routeProduct = product;
            if (view === 'full route') return TestBed.createComponent(ProductCardComponent);
            const fixture = TestBed.createComponent(ProductModalComponent);
            fixture.componentInstance.selectedProduct = product;
            fixture.componentInstance.selectedVariantId = product.variants[0].id;
            return fixture;
        }

        it(`shows bundle composition and selected variant savings in the ${view}`, () => {
            const fixture = render();
            fixture.detectChanges();
            const page: HTMLElement = fixture.nativeElement;
            expect(page.textContent).toContain('Состав набора');
            expect(page.textContent).toContain('Крем');
            expect(page.textContent).toContain('30 мл');
            expect(page.textContent).toContain('2 шт.');
            expect(page.textContent).toContain('Косметичка');
            expect(page.textContent).toContain('Подарок');
            expect(page.textContent).not.toContain('По отдельности');
            expect(page.textContent).not.toContain('Выгода');

            Array.from(page.querySelectorAll<HTMLButtonElement>('button'))
                .find(button => button.textContent?.includes('Узнать цену'))
                ?.click();
            fixture.detectChanges();
            const comparison = page.querySelector('.bundle-comparison');
            expect(comparison?.textContent).toMatch(/По отдельности\s*48\.00 р\./);
            expect(comparison?.textContent).toMatch(/Выгода\s*12\.00 р\./);
            const variants = page.querySelectorAll<HTMLButtonElement>(variantSelector);
            variants[1].click();
            fixture.detectChanges();
            expect(page.querySelector('.bundle-comparison')?.textContent).toMatch(/Выгода\s*0\.01 р\./);
            variants[2].click();
            fixture.detectChanges();
            expect(page.textContent).not.toContain('По отдельности');
        });

        it(`labels a managed bundle in the ${view} without a product volume`, () => {
            const fixture = render(managedBundle);
            if (fixture.componentInstance instanceof ProductModalComponent) fixture.componentInstance.selectedVariantId = null;
            fixture.detectChanges();
            const page: HTMLElement = fixture.nativeElement;
            const offer = page.querySelector(view === 'full route' ? '.price-block' : '.product-details-side');

            expect(offer?.textContent).toContain('1 набор');
            expect(page.textContent).not.toMatch(/\b0\s*мл/);
            expect(page.querySelector('a[href^="/brand/"]')).toBeNull();
            expect(page.textContent).not.toMatch(/Нет информации о составе|Информация о составе будет добавлена позже/);
            expect(page.querySelector('app-bundle-items')?.textContent).toContain('30 мл');

            Array.from(page.querySelectorAll<HTMLButtonElement>('button'))
                .find(button => /в корзину/i.test(button.textContent ?? ''))
                ?.click();
            expect(addProductToCart).toHaveBeenCalledOnceWith('offer');
        });

        for (const isPriceHidden of [false, true]) {
            it(`shows links and a ${isPriceHidden ? 'revealable' : 'visible'} price and savings in the ${view}`, () => {
                const fixture = render({ ...managedBundle, isPriceHidden });
                fixture.detectChanges();
                const page: HTMLElement = fixture.nativeElement;
                const price = page.querySelector(view === 'full route' ? '.price-block' : '.modal-header');
                const composition = page.querySelector('app-bundle-items');
                const links = Array.from(composition?.querySelectorAll('a') ?? []);
                expect(links.map(link => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
                    ['Крем', '/product/cream'],
                    ['Сыворотка', '/product/serum'],
                ]);
                expect(composition?.textContent).toContain('Косметичка');

                const reveal = Array.from(price?.querySelectorAll('button') ?? []).find(button =>
                    button.textContent?.includes('Узнать цену'),
                );
                if (isPriceHidden) {
                    expect(reveal).toBeDefined();
                    expect(price?.textContent).not.toMatch(/412\.40|515\.40|103\.00|Выгода/);
                    reveal?.click();
                    fixture.detectChanges();
                } else {
                    expect(reveal).toBeUndefined();
                }

                expect(price?.textContent).toMatch(/412\.40\s*р\./);
                expect(price?.querySelector('.bundle-comparison')?.textContent).toMatch(/По отдельности\s*515\.40 р\./);
                expect(price?.querySelector('.bundle-comparison')?.textContent).toMatch(/Выгода\s*103\.00 р\./);
                expect(composition?.querySelector('.bundle-comparison')).toBeNull();
            });
        }
    }
});

describe('Bundle component navigation', () => {
    let pendingCream: Subject<{ data: ProductModel }>;

    beforeEach(() => {
        pendingCream = new Subject();
        const serum = {
            ...bundle,
            id: 'serum',
            title: 'Сыворотка',
            fullTitle: 'Сыворотка',
            variants: [{ ...variantFields, id: 'serum-variant', productId: 'serum', price: 140, volume: 15, isDefault: true }],
            bundleItems: undefined,
            bundleSeparatePriceCents: undefined,
            bundles: [{ id: managedBundle.id, title: managedBundle.title }],
        };
        TestBed.configureTestingModule({
            providers: [
                provideRouter([{ path: 'product/:id', component: ProductCardComponent }]),
                {
                    provide: ProductService,
                    useValue: {
                        getById: (id: string) => {
                            if (id === 'cream') return pendingCream;
                            return of({ data: id === 'bundle' ? { ...managedBundle, isPriceHidden: true } : serum });
                        },
                        getAll: () => of({ data: [], length: 0 }),
                    },
                },
                { provide: AuthService, useValue: {} },
                { provide: CartService, useValue: { addingVariantId: () => null } },
                { provide: LoginModalService, useValue: {} },
            ],
        });
        TestBed.inject(NgbModalConfig).animation = false;
    });

    async function followLink(link: HTMLAnchorElement) {
        const navigation = firstValueFrom(TestBed.inject(Router).events.pipe(filter(event => event instanceof NavigationEnd)));
        link.click();
        await navigation;
    }

    it('loads the selected component within the same route and ignores the replaced request', async () => {
        const harness = await RouterTestingHarness.create('/product/bundle');
        const page = harness.routeNativeElement!;
        Array.from(page.querySelectorAll('button'))
            .find(button => button.textContent?.includes('Узнать цену'))
            ?.click();
        harness.detectChanges();
        expect(page.textContent).toContain('412.40');
        const cream = page.querySelector<HTMLAnchorElement>('app-bundle-items a[href="/product/cream"]');
        expect(cream).not.toBeNull();
        if (!cream) return;

        await followLink(cream);
        harness.detectChanges();
        expect(page.textContent).toContain('Загружаем информацию о товаре');
        expect(page.querySelector('h1')).toBeNull();

        await harness.navigateByUrl('/product/serum');
        pendingCream.next({ data: { ...bundle, id: 'cream', fullTitle: 'Крем' } });
        harness.detectChanges();
        expect(page.querySelector('h1')?.textContent?.trim()).toBe('Сыворотка');
        expect(page.textContent).toContain('Узнать цену');
        expect(page.textContent).not.toContain('412.40');
    });

    it('keeps quick view open on modified clicks and closes it on ordinary navigation', async () => {
        const harness = await RouterTestingHarness.create('/product/bundle');
        const modal = TestBed.inject(NgbModal);
        TestBed.inject(NgZone).run(() => {
            const dialog = modal.open(ProductModalComponent);
            dialog.componentInstance.selectedProduct = managedBundle;
        });
        try {
            await harness.fixture.whenStable();
            const serum = document.querySelector<HTMLAnchorElement>('ngb-modal-window app-bundle-items a[href="/product/serum"]');
            expect(serum).not.toBeNull();
            if (!serum) return;

            serum.addEventListener('click', event => event.preventDefault(), { once: true });
            serum.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
            expect(modal.hasOpenModals()).toBeTrue();
            expect(TestBed.inject(Router).url).toBe('/product/bundle');

            await followLink(serum);
            harness.detectChanges();
            expect(modal.hasOpenModals()).toBeFalse();
            expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Сыворотка');
        } finally {
            modal.dismissAll();
        }
    });

    it('links from the component card to a bundle without showing its hidden price or savings', async () => {
        const harness = await RouterTestingHarness.create('/product/serum');
        const page = harness.routeNativeElement!;
        const promotion = page.querySelector('.bundle-memberships');
        expect(promotion?.textContent).toContain('Входит в набор');
        const link = promotion?.querySelector<HTMLAnchorElement>('a[href="/product/bundle"]');
        expect(link?.textContent?.trim()).toBe(managedBundle.title);
        expect(promotion?.textContent).not.toMatch(/412\.40|515\.40|103\.00|Выгода/);
        if (!link) return;

        await followLink(link);
        harness.detectChanges();
        expect(page.querySelector('h1')?.textContent?.trim()).toBe(managedBundle.fullTitle);
        expect(page.querySelector('.price-block')?.textContent).toContain('Узнать цену');
        expect(page.querySelector('.bundle-comparison')).toBeNull();
        expect(page.querySelector('.bundle-memberships')).toBeNull();
    });
});
