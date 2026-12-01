import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { routes } from '../../app.routes';
import { MaintenanceGuard } from '../../shared/guards/maintenance.guard';
import { AuthService } from '../../shared/services/auth.service';
import { CartService } from '../../shared/services/cart.service';
import { LoginModalService } from '../../shared/services/login-modal.service';

const timestamps = { createdAt: '2026-11-20T10:00:00Z', updatedAt: '2026-11-20T10:00:00Z' };

function product(id: string, title: string) {
    return {
        ...timestamps,
        id,
        title,
        fullTitle: title,
        description: null,
        image: 'assets/images/products/no-image.png',
        methodOfUse: null,
        composition: null,
        brandId: 'brand',
        brand: { ...timestamps, id: 'brand', title: 'Марка', description: '' },
        productTypeId: 'cream',
        productType: { ...timestamps, id: 'cream', title: 'Крем', description: null },
        countries: [],
        categories: [],
        productScopes: [],
        promotions: [],
        promoCodes: [],
        isPriceHidden: false,
        isDeleted: false,
        variants: [
            {
                ...timestamps,
                id: id + '-small',
                productId: id,
                price: 24,
                costPrice: 12,
                volume: 30,
                isDefault: true,
                isDeleted: false,
                promotionPrice: { finalCents: 1800, savingCents: 600, promotionId: 'promo' },
            },
            {
                ...timestamps,
                id: id + '-archived',
                productId: id,
                price: 30,
                costPrice: 15,
                volume: 40,
                isDefault: false,
                isDeleted: true,
            },
            {
                ...timestamps,
                id: id + '-large',
                productId: id,
                price: 36,
                costPrice: 18,
                volume: 60,
                isDefault: false,
                isDeleted: false,
                promotionPrice: { finalCents: 3600, savingCents: 0, promotionId: null },
            },
        ],
    };
}

describe('Public product collection', () => {
    const url = environment.server_url + '/collections';
    const collection = { slug: 'daily-care', title: 'Ежедневный уход', description: 'Уход для <b>сухой</b> кожи.' };
    let http: HttpTestingController;
    let addProductToCart: jasmine.Spy;

    beforeEach(() => {
        addProductToCart = jasmine.createSpy('addProductToCart').and.resolveTo(undefined);
        TestBed.configureTestingModule({
            providers: [
                provideRouter(routes.filter(route => route.path?.startsWith('collections/'))),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: MaintenanceGuard, useValue: { canActivate: () => true } },
                { provide: AuthService, useValue: { phoneCheckoutEnabled: true } },
                { provide: CartService, useValue: { addingVariantId: () => null, addProductToCart } },
                { provide: LoginModalService, useValue: {} },
            ],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('shows the collection in the published order and adds the selected variant to the cart', async () => {
        const harness = await RouterTestingHarness.create('/collections/daily-care');
        const root = harness.routeNativeElement!;
        expect(root.querySelector('[role="status"]')?.textContent).toContain('Загружаем подборку');
        http.expectOne({ method: 'GET', url: url + '/daily-care' }).flush({
            status: 'success',
            data: { ...collection, products: [product('evening', 'Увлажняющий крем'), product('morning', 'Дневной крем')] },
        });
        harness.detectChanges();

        expect(root.querySelector('h1')?.textContent).toBe('Ежедневный уход');
        expect(root.textContent).toContain('Уход для <b>сухой</b> кожи.');
        expect(root.querySelector('b')).toBeNull();
        expect(Array.from(root.querySelectorAll('.product-card .product-name'), name => name.textContent?.trim())).toEqual([
            'Увлажняющий крем',
            'Дневной крем',
        ]);
        expect(root.querySelector('app-product-filter, app-pagination, .results-toolbar, .catalog-consult')).toBeNull();

        const card = root.querySelector('.product-card')!;
        expect(card.querySelector('.price')?.textContent).toContain('18.00');
        const volumes = card.querySelectorAll<HTMLButtonElement>('.variant');
        expect(Array.from(volumes, button => button.textContent?.trim())).toEqual(['30 мл', '60 мл']);
        volumes[1].click();
        harness.detectChanges();
        expect(card.querySelector('.price')?.textContent).toContain('36.00');
        card.querySelector<HTMLButtonElement>('.add-button')!.click();
        expect(addProductToCart).toHaveBeenCalledOnceWith('evening-large');
    });

    it('clears the previous cards while loading another slug and shows a catalog link on 404', async () => {
        const harness = await RouterTestingHarness.create('/collections/daily-care');
        http.expectOne(url + '/daily-care').flush({
            status: 'success',
            data: { ...collection, products: [product('evening', 'Увлажняющий крем')] },
        });
        harness.detectChanges();
        expect(harness.routeNativeElement?.querySelector('.product-card')).not.toBeNull();

        await harness.navigateByUrl('/collections/hidden');
        const root = harness.routeNativeElement!;
        expect(root.querySelector('.product-card')).toBeNull();
        expect(root.querySelector('[role="status"]')).not.toBeNull();
        http.expectOne(url + '/hidden').flush(null, { status: 404, statusText: 'Not Found' });
        harness.detectChanges();
        expect(root.querySelector('h1')?.textContent).toContain('Подборка недоступна');
        expect(root.querySelector('a[href="/products"]')).not.toBeNull();
        expect(root.querySelector('button')).toBeNull();
    });

    it('retries a transient failure and shows an empty published collection', async () => {
        const harness = await RouterTestingHarness.create('/collections/daily-care');
        const root = harness.routeNativeElement!;
        http.expectOne(url + '/daily-care').flush(null, { status: 503, statusText: 'Service Unavailable' });
        harness.detectChanges();
        expect(root.querySelector('h1')?.textContent).toContain('Не удалось загрузить подборку');
        expect(root.querySelector('a[href="/products"]')).not.toBeNull();
        root.querySelector<HTMLButtonElement>('button')!.click();
        harness.detectChanges();
        expect(root.querySelector('[role="status"]')).not.toBeNull();
        http.expectOne(url + '/daily-care').flush({ status: 'success', data: { ...collection, products: [] } });
        harness.detectChanges();
        expect(root.querySelector('h1')?.textContent).toBe('Ежедневный уход');
        expect(root.textContent).toContain('В этой подборке пока нет товаров');
        expect(root.querySelector('.product-card')).toBeNull();
        expect(root.querySelector('a[href="/products"]')).not.toBeNull();
    });
});
