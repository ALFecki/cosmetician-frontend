import { Location } from '@angular/common';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NgbConfig, NgbModal, NgbOffcanvas } from '@ng-bootstrap/ng-bootstrap';
import { filter, firstValueFrom, of } from 'rxjs';
import { ProductsComponent } from './products.component';
import { routes } from '../../../app.routes';
import { ProductModel } from '../../models/product.model';
import { DiscountType, PromotionModel } from '../../models/promotion.model';
import { ProductService } from '../../services/product.service';
import { BrandService } from '../../services/brand.service';
import { CategoryService } from '../../services/category.service';
import { ProductScopeService } from '../../services/product_scope.service';
import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';
import { LoginModalService } from '../../services/login-modal.service';
import { MaintenanceService } from '../../services/maintenance.service';

const brandId = '93e8c310-964b-493f-ad25-d3f9c9b9334a';
const secondBrandId = '54e82bd9-c660-46de-a1af-010bd7fe3132';
const categoryId = '5f691ad0-b55e-482b-9778-66c41a207922';

describe('Rendered catalog filters and quick view', () => {
    let products: jasmine.Spy;
    beforeEach(() => {
        spyOnProperty(window, 'innerWidth').and.returnValue(390);
        spyOn(window, 'scrollTo');
        products = jasmine.createSpy('getAll').and.returnValue(of({ data: [], length: 0 }));
        TestBed.configureTestingModule({
            imports: [ProductsComponent],
            providers: [
                provideRouter(routes.filter(route => route.path === 'products' || route.path === 'bundles')),
                { provide: ProductService, useValue: { getAll: products } },
                {
                    provide: BrandService,
                    useValue: {
                        getAll: () =>
                            of({
                                data: [
                                    { id: brandId, title: 'Phyris' },
                                    { id: secondBrandId, title: 'Magiray' },
                                ],
                            }),
                    },
                },
                { provide: CategoryService, useValue: { getAll: () => of({ data: [{ id: categoryId, title: 'Увлажнение' }] }) } },
                { provide: ProductScopeService, useValue: { getAll: () => of({ data: [] }) } },
                { provide: CartService, useValue: { addingVariantId: () => null } },
                { provide: AuthService, useValue: {} },
                { provide: LoginModalService, useValue: {} },
                { provide: MaintenanceService, useValue: { checkMaintenanceStatus: () => Promise.resolve(false) } },
            ],
        });
        TestBed.inject(NgbConfig).animation = false;
    });
    afterEach(() => {
        TestBed.inject(NgbOffcanvas).dismiss();
        TestBed.inject(NgbModal).dismissAll();
    });
    function createFixture() {
        const fixture = TestBed.createComponent(ProductsComponent);
        fixture.detectChanges();
        return fixture;
    }
    function open(fixture: ComponentFixture<ProductsComponent>) {
        const opener: HTMLButtonElement = fixture.nativeElement.querySelector('.open-filters');
        opener.style.display = 'block';
        opener.focus();
        opener.click();
        TestBed.inject(ApplicationRef).tick();
        fixture.detectChanges();
        tick(150);
        return opener;
    }
    for (const action of ['close', 'Escape', 'backdrop']) {
        it(`opens a modal filter panel and restores focus after ${action}`, fakeAsync(() => {
            const fixture = createFixture();
            const opener = open(fixture);
            const panel = document.querySelector<HTMLElement>('ngb-offcanvas-panel');
            expect(panel).not.toBeNull();
            expect(panel?.contains(document.activeElement)).toBeTrue();
            expect(document.body.style.overflow).toBe('hidden');
            if (action === 'close') panel?.querySelector<HTMLButtonElement>('[aria-label="Закрыть фильтры"]')?.click();
            if (action === 'Escape') panel?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            if (action === 'backdrop')
                document
                    .querySelector<HTMLElement>('ngb-offcanvas-backdrop')
                    ?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
            tick(150);
            fixture.detectChanges();
            expect(document.querySelector('ngb-offcanvas-panel')).toBeNull();
            expect(document.activeElement).toBe(opener);
            expect(document.body.style.overflow).not.toBe('hidden');
        }));
    }
    it('contains keyboard focus inside the mobile panel', fakeAsync(() => {
        open(createFixture());
        const panel = document.querySelector<HTMLElement>('ngb-offcanvas-panel');
        const close = panel?.querySelector<HTMLButtonElement>('[aria-label="Закрыть фильтры"]');
        const apply = panel?.querySelector<HTMLButtonElement>('.apply-filters');
        expect(close).not.toBeNull();
        expect(apply).not.toBeNull();
        close?.focus();
        close?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(apply ?? null);
        apply?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
        expect(document.activeElement).toBe(close ?? null);
    }));
    it('loads URL filters and restores both the results and form when going back', async () => {
        const harness = await RouterTestingHarness.create('/products');
        products.calls.reset();
        await harness.navigateByUrl(
            '/products?brand=' +
                brandId +
                '&brand=' +
                secondBrandId +
                '&category=' +
                categoryId +
                '&q=крем&minPrice=0&maxPrice=120.50&minVolume=1.5&promo=true&sort=price-desc&utm_source=chat',
        );
        expect(products).toHaveBeenCalledOnceWith(
            jasmine.objectContaining({
                title: 'крем',
                brandId: [brandId, secondBrandId],
                categoryId: [categoryId],
                minPrice: 0,
                maxPrice: 120.5,
                minVolume: 1.5,
                hasPromotion: true,
                sort: '-price',
                page: 1,
            }),
        );
        const page = harness.routeNativeElement!;
        const input = page.querySelector<HTMLInputElement>('app-product-filter input[name="title"]')!;
        expect(input.value).toBe('крем');
        expect(page.querySelector('.active-filters')?.textContent).toContain('Phyris');
        page.querySelector<HTMLButtonElement>('.active-filters button[aria-label="Убрать фильтр Phyris"]')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(products.calls.mostRecent().args[0].brandId).toEqual([secondBrandId]);
        const router = TestBed.inject(Router);
        expect(router.parseUrl(router.url).queryParams['utm_source']).toBe('chat');

        router.setUpLocationChangeListener();
        const restored = firstValueFrom(router.events.pipe(filter(event => event instanceof NavigationEnd)));
        TestBed.inject(Location).back();
        await restored;
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(products.calls.mostRecent().args[0].brandId).toEqual([brandId, secondBrandId]);
        expect(page.querySelector('.active-filters')?.textContent).toContain('Phyris');
    });

    it('only applies mobile edits on submit, then clears the URL on reset', async () => {
        const harness = await RouterTestingHarness.create('/products?q=крем&promo=true&utm_source=chat');
        const page = harness.routeNativeElement!;
        const router = TestBed.inject(Router);
        const opener = page.querySelector<HTMLButtonElement>('.open-filters')!;
        products.calls.reset();
        opener.click();
        TestBed.inject(ApplicationRef).tick();
        await harness.fixture.whenStable();
        harness.detectChanges();
        const panel = document.querySelector<HTMLElement>('ngb-offcanvas-panel')!;
        const input = panel.querySelector<HTMLInputElement>('input[name="title"]')!;
        expect(input.value).toBe('крем');
        input.value = 'сыворотка';
        input.dispatchEvent(new Event('input'));
        harness.detectChanges();
        expect(products).not.toHaveBeenCalled();
        panel.querySelector<HTMLButtonElement>('[aria-label="Закрыть фильтры"]')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(router.parseUrl(router.url).queryParams['q']).toBe('крем');

        opener.click();
        TestBed.inject(ApplicationRef).tick();
        await harness.fixture.whenStable();
        harness.detectChanges();
        const reopened = document.querySelector<HTMLElement>('ngb-offcanvas-panel')!;
        const draft = reopened.querySelector<HTMLInputElement>('input[name="title"]')!;
        expect(draft.value).toBe('крем');
        draft.value = 'сыворотка';
        draft.dispatchEvent(new Event('input'));
        TestBed.inject(ApplicationRef).tick();
        reopened.querySelector<HTMLButtonElement>('.apply-filters')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(products).toHaveBeenCalledOnceWith(jasmine.objectContaining({ title: 'сыворотка', hasPromotion: true, page: 1 }));
        expect(router.parseUrl(router.url).queryParams['q']).toBe('сыворотка');
        expect(document.querySelector('ngb-offcanvas-panel')).toBeNull();

        page.querySelector<HTMLButtonElement>('.empty-state button')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(router.parseUrl(router.url).queryParams).toEqual({ utm_source: 'chat' });
        expect(products.calls.mostRecent().args[0].title).toBeUndefined();
        expect(products.calls.mostRecent().args[0].hasPromotion).toBeUndefined();
    });

    it('keeps the unapplied desktop draft when the user sorts the applied results', async () => {
        const harness = await RouterTestingHarness.create('/products?q=крем');
        const page = harness.routeNativeElement!;
        const input = page.querySelector<HTMLInputElement>('input[name="title"]')!;
        input.value = 'сыворотка';
        input.dispatchEvent(new Event('input'));
        const sort = page.querySelector<HTMLSelectElement>('.sort-controls select')!;
        sort.value = 'price-desc';
        sort.dispatchEvent(new Event('change'));
        await harness.fixture.whenStable();
        harness.detectChanges();
        await harness.fixture.whenStable();
        expect(products.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ title: 'крем', sort: '-price' }));
        expect(input.value).toBe('сыворотка');
    });

    it('keeps an invalid price in the draft and explains how to fix it', async () => {
        const harness = await RouterTestingHarness.create('/products');
        const page = harness.routeNativeElement!;
        const input = page.querySelector<HTMLInputElement>('input[name="minPrice"]')!;
        input.closest('details')!.open = true;
        await harness.fixture.whenStable();
        products.calls.reset();
        input.value = '12.345';
        input.dispatchEvent(new Event('input'));
        input.closest('details')!.open = false;
        harness.detectChanges();
        page.querySelector<HTMLButtonElement>('.apply-filters')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        expect(input.closest('details')!.open).toBeTrue();
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(input.value).toBe('12.345');
        expect(page.querySelector('.filter-error')?.textContent).toContain('двух знаков');
        expect(products).not.toHaveBeenCalled();
        expect(TestBed.inject(Router).url).toBe('/products');
    });

    it('ignores malformed URL filters and enables the bundles tab for a shared link', async () => {
        const harness = await RouterTestingHarness.create('/products');
        const all = harness.routeNativeElement!;
        expect(all.querySelector('a[href="/products"]')?.getAttribute('aria-current')).toBe('page');
        expect(products.calls.mostRecent().args[0].hasBundle).toBeUndefined();
        expect(all.querySelector('a[href="/bundles"]')?.textContent?.trim()).toBe('Наборы');

        await harness.navigateByUrl('/bundles?q=маска&brand=invalid&minPrice=1e40&minVolume=1.5x&maxVolume=50&sort=createdAt');
        const bundles = harness.routeNativeElement!;
        expect(bundles.querySelector('h1')?.textContent?.trim()).toBe('Наборы');
        expect(products.calls.mostRecent().args[0]).toEqual(
            jasmine.objectContaining({ title: 'маска', hasBundle: true, maxVolume: 50, sort: '-created_at' }),
        );
        expect(products.calls.mostRecent().args[0].brandId).toBeUndefined();
        expect(products.calls.mostRecent().args[0].minPrice).toBeUndefined();
        expect(products.calls.mostRecent().args[0].minVolume).toBeUndefined();

        bundles.querySelector<HTMLButtonElement>('.empty-state button')!.click();
        await harness.fixture.whenStable();
        harness.detectChanges();
        const query = products.calls.mostRecent().args[0];
        expect(query.hasBundle).toBeTrue();
        expect(query.title).toBeUndefined();
        expect(TestBed.inject(Router).url).toBe('/bundles?sort=createdAt');
    });
    for (const input of ['brandId', 'categoryId'] as const) {
        it(`reloads the current collection and resets pagination when ${input} changes`, fakeAsync(() => {
            const fixture = createFixture();
            fixture.componentRef.setInput(input, 'first');
            fixture.detectChanges();
            tick();
            fixture.componentInstance.currentPage = 3;
            products.calls.reset();
            fixture.componentRef.setInput(input, 'second');
            fixture.detectChanges();
            tick();
            expect(products).toHaveBeenCalledTimes(1);
            expect(products.calls.mostRecent()?.args[0][input]).toEqual(['second']);
            expect(products.calls.mostRecent()?.args[0].page).toBe(1);
        }));
    }
    it('uses complete rows for the page sizes and returns to page one after a size change', () => {
        products.and.returnValue(of({ data: [{ id: 'cream', title: 'Крем', variants: [] }], length: 60 }));
        const fixture = createFixture();
        const page: HTMLElement = fixture.nativeElement;
        const size = page.querySelector<HTMLSelectElement>('#itemsPerPage')!;
        expect(Array.from(size.options, option => option.value)).toEqual(['12', '24', '48']);
        expect(size.value).toBe('12');
        expect(products.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ limit: 12, page: 1 }));

        page.querySelector<HTMLButtonElement>('[aria-label="Следующая страница"]')!.click();
        fixture.detectChanges();
        expect(products.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ limit: 12, page: 2 }));

        size.value = '24';
        size.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(products.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ limit: 24, page: 1 }));
    });

    it('opens quick view from the product link with the customer selected variant id', () => {
        const fixture = createFixture();
        const modal = { componentInstance: {} as Record<string, unknown> };
        spyOn(TestBed.inject(NgbModal), 'open').and.returnValue(modal as never);
        (Object.getOwnPropertyDescriptor(window, 'innerWidth')?.get as jasmine.Spy).and.returnValue(1200);
        const product = {
            id: 'care',
            title: 'Care',
            variants: [
                { id: 'small', price: 10, volume: 10 },
                { id: 'large', price: 20, volume: 20 },
            ],
        } as ProductModel;
        fixture.componentInstance.products$ = of([product]);
        fixture.componentInstance.selectVariant(product, 'large');
        fixture.detectChanges();
        const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.product-name');
        expect(link.getAttribute('href')).toBe('/product/care');
        link.click();
        expect(modal.componentInstance['selectedVariantId']).toBe('large');
    });
    it('displays the selected variant’s quoted price and ignores old promotions when Go reports no saving', () => {
        const fixture = createFixture();
        const product = {
            id: 'care',
            title: 'Care',
            variants: [
                { id: 'small', price: 10, volume: 10, promotionPrice: { finalCents: 625, savingCents: 375, promotionId: 'best' } },
                { id: 'large', price: 20, volume: 20, promotionPrice: { finalCents: 2000, savingCents: 0, promotionId: null } },
            ],
            promotions: [
                {
                    id: 'legacy',
                    discountType: DiscountType.PERCENTAGE,
                    discountValue: 10,
                    priority: 99,
                    validFrom: new Date('2000-01-01'),
                    validUntil: new Date('2999-01-01'),
                    isActive: true,
                } as PromotionModel,
            ],
        } as unknown as ProductModel;
        fixture.componentInstance.products$ = of([product]);
        fixture.detectChanges();
        const card: HTMLElement = fixture.nativeElement.querySelector('.product-card');
        expect(card.querySelector('.price')?.textContent).toContain('6.25');
        expect(card.querySelector('.discount-badge')?.textContent).toBe('-37,5%');
        card.querySelectorAll<HTMLButtonElement>('.variant')[1].click();
        fixture.detectChanges();
        expect(card.querySelector('.price')?.textContent).toContain('20.00');
        expect(card.querySelector('.discount-badge')).toBeNull();
    });

    it('shows bundle savings for the selected variant only after its price is revealed', () => {
        const fixture = createFixture();
        const product = {
            id: 'bundle',
            title: 'Набор',
            isPriceHidden: true,
            bundleItems: [{ variantId: 'item', name: 'Крем', volume: 30, quantity: 2, isGift: false }],
            bundleSeparatePriceCents: 4800,
            variants: [
                { id: 'small', price: 45, volume: 30, promotionPrice: { finalCents: 3880, savingCents: 620, promotionId: 'offer' } },
                { id: 'large', price: 48, volume: 60 },
            ],
        } as ProductModel;
        fixture.componentInstance.products$ = of([product]);
        fixture.detectChanges();
        const card: HTMLElement = fixture.nativeElement.querySelector('.product-card');
        expect(card.textContent).not.toContain('Выгода');
        card.querySelector<HTMLButtonElement>('.reveal-price')?.click();
        fixture.detectChanges();
        expect(card.textContent).toContain('Выгода 9.20 BYN');
        card.querySelectorAll<HTMLButtonElement>('.variant')[1].click();
        fixture.detectChanges();
        expect(card.textContent).not.toContain('Выгода');
    });

    it('reveals a managed bundle price and savings without a choice of volumes', () => {
        const fixture = createFixture();
        const dates = { createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-01') };
        const product = {
            id: 'bundle',
            title: 'Ежедневный уход',
            fullTitle: 'Набор для ежедневного ухода',
            description: '',
            image: 'assets/images/products/no-image.png',
            brandId: 'bundle-brand',
            brand: { id: 'bundle-brand', title: 'SkViDerm', description: '', ...dates },
            productScopeIds: [],
            productScopes: [],
            productTypeId: 'bundle-type',
            productType: { id: 'bundle-type', title: 'Набор', description: '', ...dates },
            categories: [],
            countries: [],
            promotions: [],
            promoCodes: [],
            isManagedBundle: true,
            isPriceHidden: true,
            bundleItems: [{ productId: 'cream', variantId: 'cream-variant', name: 'Крем', volume: 30, quantity: 2, isGift: false }],
            bundleSeparatePriceCents: 51540,
            isDeleted: false,
            variants: [
                { id: 'offer', productId: 'bundle', price: 412.4, costPrice: 20, volume: 0, isDefault: true, isDeleted: false, ...dates },
            ],
            ...dates,
        };
        fixture.componentInstance.products$ = of([product]);
        fixture.detectChanges();
        const card: HTMLElement = fixture.nativeElement.querySelector('.product-card');

        expect(card.querySelector('.product-type')?.textContent).toBe('Набор');
        expect(card.textContent).not.toMatch(/412\.40|103\.00|Выгода/);
        const reveal = card.querySelector<HTMLButtonElement>('.reveal-price');
        expect(reveal?.textContent).toContain('Узнать цену');
        reveal?.click();
        fixture.detectChanges();
        expect(card.querySelector('.price')?.textContent).toContain('412.40');
        expect(card.textContent).toContain('Выгода 103.00 BYN');
        expect(card.querySelector('.variant')).toBeNull();
    });
});
