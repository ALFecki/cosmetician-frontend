import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductModel } from '../../models/product.model';
import { ProductService } from '../../services/product.service';
import { ProductCarouselComponent } from './product-carousel.component';

const date = new Date('2026-01-01');
const dates = { createdAt: date, updatedAt: date };

function product(id: string, title: string): ProductModel {
    return {
        id,
        title,
        fullTitle: title,
        description: '',
        image: '',
        brandId: 'brand',
        brand: { id: 'brand', title: 'SkViDerm', description: '', ...dates },
        productTypeId: 'type',
        productType: { id: 'type', title: 'Уход', description: '', ...dates },
        categories: [],
        countries: [],
        productScopeIds: [],
        productScopes: [],
        promotions: [],
        promoCodes: [],
        isDeleted: false,
        variants: [
            { id: id + '-offer', productId: id, price: 470, volume: 30, costPrice: 200, isDefault: true, isDeleted: false, ...dates },
        ],
        ...dates,
    };
}

const bundle = product('bundle', 'Набор ухода');
bundle.bundleSeparatePriceCents = 51540;
bundle.bundleItems = [{ variantId: 'cream-offer', name: 'Крем', quantity: 2, isGift: false }];
bundle.variants[0].promotionPrice = { finalCents: 41240, savingCents: 5760, promotionId: 'promotion' };

describe('Storefront product carousel', () => {
    let fixture: ComponentFixture<ProductCarouselComponent>;
    let getAll: jasmine.Spy;

    beforeEach(() => {
        getAll = jasmine.createSpy('getAll');
        TestBed.configureTestingModule({
            imports: [ProductCarouselComponent],
            providers: [provideRouter([]), { provide: ProductService, useValue: { getAll } }],
        });
        fixture = TestBed.createComponent(ProductCarouselComponent);
    });

    it('shows a real product link and bundle savings based on the displayed price', () => {
        const hidden = { ...bundle, id: 'hidden', title: 'Скрытый набор', isPriceHidden: true };
        getAll.and.returnValue(of({ data: [bundle, hidden], length: 2 }));
        fixture.detectChanges();

        const page: HTMLElement = fixture.nativeElement;
        const link = page.querySelector<HTMLAnchorElement>('.story-card a.product-name');
        expect(link?.getAttribute('href')).toBe('/product/bundle');
        expect(page.querySelector('.story-card')?.textContent).toContain('412.40');
        expect(page.querySelector('.bundle-savings')?.textContent).toMatch(/Выгода\s+103\.00\s+BYN/);
        expect(page.textContent).not.toContain('Скрытый набор');
    });

    it('places a qualifying bundle from the focused request before the regular assortment once', () => {
        const ordinary = product('regular', 'Обычный товар');
        const withoutSavings = { ...bundle, id: 'full-price', title: 'Без выгоды', bundleSeparatePriceCents: 40000 };
        getAll.and.callFake(filters =>
            of({
                data: filters.hasBundle ? [withoutSavings, bundle] : [ordinary, bundle],
                length: 2,
            }),
        );
        fixture.componentRef.setInput('featureBundles', true);
        fixture.detectChanges();

        const page: HTMLElement = fixture.nativeElement;
        expect(getAll).toHaveBeenCalledWith(jasmine.objectContaining({ hasBundle: true }));
        expect(Array.from(page.querySelectorAll('.product-name')).map(link => link.textContent?.trim())).toEqual([
            'Набор ухода',
            'Обычный товар',
        ]);
    });

    it('still shows the regular assortment when the additional bundle request fails', () => {
        const ordinary = product('regular', 'Обычный товар');
        getAll.and.callFake(filters =>
            filters.hasBundle ? throwError(() => new Error('Unavailable')) : of({ data: [ordinary], length: 1 }),
        );
        fixture.componentRef.setInput('featureBundles', true);
        fixture.detectChanges();

        const page: HTMLElement = fixture.nativeElement;
        expect(getAll).toHaveBeenCalledWith(jasmine.objectContaining({ hasBundle: true }));
        expect(page.querySelector('.product-name')?.textContent).toContain('Обычный товар');
        expect(page.querySelector('[role="alert"]')).toBeNull();
    });
});
