import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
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

describe('Rendered product bundles', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [ProductCardComponent, ProductModalComponent],
            providers: [
                provideRouter([]),
                { provide: ActivatedRoute, useValue: { params: of({ id: bundle.id }) } },
                {
                    provide: ProductService,
                    useValue: {
                        getById: () => of({ data: { ...bundle } }),
                        getAll: () => of({ data: [], length: 0 }),
                    },
                },
                { provide: AuthService, useValue: {} },
                { provide: CartService, useValue: { addingVariantId: () => null } },
                { provide: LoginModalService, useValue: {} },
            ],
        });
    });

    for (const [view, variantSelector] of [
        ['full route', '.variant-btn-detail'],
        ['quick view', '.variant-btn'],
    ] as const) {
        function render(): ComponentFixture<ProductCardComponent | ProductModalComponent> {
            if (view === 'full route') return TestBed.createComponent(ProductCardComponent);
            const fixture = TestBed.createComponent(ProductModalComponent);
            fixture.componentInstance.selectedProduct = bundle;
            fixture.componentInstance.selectedVariantId = 'small';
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
            expect(comparison?.textContent).toMatch(/Цена набора\s*36\.00 р\./);
            expect(comparison?.textContent).toMatch(/Выгода\s*12\.00 р\./);
            const variants = page.querySelectorAll<HTMLButtonElement>(variantSelector);
            variants[1].click();
            fixture.detectChanges();
            expect(page.querySelector('.bundle-comparison')?.textContent).toMatch(/Выгода\s*0\.01 р\./);
            variants[2].click();
            fixture.detectChanges();
            expect(page.textContent).not.toContain('По отдельности');
        });
    }
});
