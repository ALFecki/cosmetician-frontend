import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NgbModalConfig } from '@ng-bootstrap/ng-bootstrap';
import { environment } from '../../../../environments/environment';
import { AdminPanelSwitcherComponent } from './admin-panel-switcher.component';

describe('Bundle administration', () => {
    const api = environment.server_url;
    const bundleUrl = api + '/admin/bundles';
    const archived = {
        productId: 'old-set',
        title: 'Архивный набор',
        items: [{ variantId: 'old-variant', name: 'Сыворотка', volume: 5, quantity: 1, isGift: false }],
    };
    let fixture: ComponentFixture<AdminPanelSwitcherComponent>;
    let root: HTMLElement;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [AdminPanelSwitcherComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
        });
        TestBed.inject(NgbModalConfig).animation = false;
        fixture = TestBed.createComponent(AdminPanelSwitcherComponent);
        http = TestBed.inject(HttpTestingController);
        root = fixture.nativeElement;
        spyOn(fixture.componentInstance, 'loadMaintenanceStatus');
        fixture.componentInstance.currentModel = 'bundles';
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    function loadBundles(data = [archived]): void {
        http.expectOne({ method: 'GET', url: bundleUrl }).flush({ status: 'success', length: data.length, data });
        fixture.detectChanges();
    }

    function button(label: string): HTMLButtonElement {
        const control = Array.from(root.querySelectorAll('button')).find(
            element => element.getAttribute('aria-label') === label || element.textContent?.trim() === label,
        );
        expect(control).withContext(label).toBeDefined();
        return control!;
    }

    function click(label: string): void {
        button(label).click();
        fixture.detectChanges();
    }

    function enter(id: string, value: string): void {
        const input = root.querySelector<HTMLInputElement>('#' + id)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    function search(query: string, product: { id: string; title: string }): void {
        enter('bundle-product-search', query);
        tick(300);
        http.expectOne({ method: 'GET', url: api + '/admin/promotion/products?q=' + query }).flush({
            status: 'success',
            length: 1,
            data: [{ ...product, fullTitle: '', brandTitle: 'Марка', priceCents: 0 }],
        });
        fixture.detectChanges();
    }

    it('guides a new card from the bundles section through its price to the selected composition', fakeAsync(() => {
        loadBundles([]);
        const admin = fixture.componentInstance;
        spyOn(admin, 'loadData');
        click('Создать карточку товара');
        expect(root.textContent).toContain('Шаг 1. Карточка и цена');
        admin.itemForm.patchValue({
            title: 'Утренний уход',
            description: 'Пенка и крем',
            brandId: 'brand',
            productTypeId: 'type',
            categoryIds: ['category'],
        });
        click('Сохранить товар');
        const card = { id: 'new-set', title: 'Утренний уход', variants: [] };
        http.expectOne({ method: 'POST', url: api + '/product' }).flush({ status: 'success', data: card });
        http.expectOne({ method: 'GET', url: api + '/product/new-set' }).flush({ status: 'success', data: card });
        tick();
        fixture.detectChanges();
        expect(root.querySelector('nav[aria-label="Разделы карточки товара"] [aria-current]')?.textContent?.trim()).toBe('Цены и объёмы');
        expect(button('Перейти к составу набора').disabled).toBeTrue();

        click('Добавить цену набора');
        TestBed.inject(ApplicationRef).tick();
        const modal = document.body.querySelector('ngb-modal-window')!;
        expect(modal.textContent).toContain('Цена набора');
        admin.variantForm.patchValue({ volume: 100, price: 72, costPrice: 42 });
        TestBed.inject(ApplicationRef).tick();
        const savePrice = Array.from(modal.querySelectorAll('button')).find(
            control => control.textContent?.trim() === 'Сохранить цену набора',
        )!;
        savePrice.click();
        http.expectOne({ method: 'POST', url: api + '/product_variant' }).flush({
            status: 'success',
            data: { id: 'set-variant', productId: card.id, volume: 100, price: 72, costPrice: 42 },
        });
        http.expectNone({ method: 'GET', url: api + '/product/new-set' });
        tick();
        fixture.detectChanges();
        expect(document.body.querySelector('ngb-modal-window')).toBeNull();
        click('Перейти к составу набора');
        loadBundles([]);
        http.expectOne({ method: 'GET', url: bundleUrl + '/new-set' }).flush({
            status: 'success',
            data: { productId: card.id, title: card.title, items: [] },
        });
        fixture.detectChanges();
        expect(root.querySelector('h1')?.textContent).toContain('Утренний уход');
        expect(root.textContent).toContain('Шаг 2. Добавьте товары и подарки');
        expect(root.querySelector('label[for=bundle-product-search]')?.textContent).toContain('Найти товар для состава');
    }));

    it('can open an archived bundle and clear its composition after a failed detail load', () => {
        loadBundles();
        expect(root.querySelector('nav [aria-current=page]')?.textContent?.trim()).toBe('Наборы');
        click('Архивный набор');
        const detail = bundleUrl + '/old-set';
        http.expectOne({ method: 'GET', url: detail }).flush('ошибка', { status: 500, statusText: 'Error' });
        fixture.detectChanges();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Не удалось загрузить состав');
        click('Повторить');
        http.expectOne({ method: 'GET', url: detail }).flush({ status: 'success', data: archived });
        fixture.detectChanges();

        expect(root.textContent).toContain('Сыворотка');
        expect(root.textContent).toContain('5 мл');
        click('Убрать позицию 1');
        const confirm = spyOn(window, 'confirm').and.returnValue(false);
        click('Товары');
        expect(confirm).toHaveBeenCalled();
        expect(fixture.componentInstance.currentModel).toBe('bundles');
        click('Сохранить состав');
        const save = http.expectOne({ method: 'PUT', url: detail });
        expect(save.request.body).toEqual({ items: [] });
        expect(fixture.componentInstance.canLeave()).toBeFalse();
        save.flush({ status: 'success', data: { ...archived, items: [] } });
        fixture.detectChanges();
        expect(fixture.componentInstance.canLeave()).toBeTrue();
        click('К списку наборов');
        expect(root.textContent).not.toContain('Архивный набор');
    });

    it('saves an exact variant and a manual gift while retaining a failed draft for retry', fakeAsync(() => {
        loadBundles([]);
        search('kit', { id: 'set', title: 'Утренний уход' });
        click('Утренний уход');
        const data = { productId: 'set', title: 'Утренний уход', items: [] };
        http.expectOne({ method: 'GET', url: bundleUrl + '/set' }).flush({ status: 'success', data });
        fixture.detectChanges();

        search('foam', { id: 'foam', title: 'Пенка' });
        click('Пенка');
        http.expectOne({ method: 'GET', url: api + '/product/foam' }).flush({
            status: 'success',
            data: {
                id: 'foam',
                title: 'Пенка',
                isDeleted: false,
                variants: [
                    { id: 'small', volume: 30, isDeleted: false },
                    { id: 'large', volume: 100, isDeleted: false },
                    { id: 'archived', volume: 200, isDeleted: true },
                ],
            },
        });
        fixture.detectChanges();
        click('Добавить 100 мл');
        expect(root.textContent).not.toContain('200 мл');
        enter('bundle-quantity-0', '2');
        click('Добавить подарок вручную');
        enter('bundle-name-1', '  Пробник крема  ');
        enter('bundle-quantity-1', '2.5');
        expect(button('Сохранить состав').disabled).toBeTrue();
        enter('bundle-quantity-1', '1');
        click('Сохранить состав');
        const put = { method: 'PUT', url: bundleUrl + '/set' };
        const items = [
            { variantId: 'large', quantity: 2, isGift: false },
            { name: 'Пробник крема', quantity: 1, isGift: true },
        ];
        const save = http.expectOne(put);
        expect(save.request.body).toEqual({ items });
        save.flush('Ошибка проверки состава', { status: 400, statusText: 'Bad Request' });
        fixture.detectChanges();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Ошибка проверки состава');
        expect(root.querySelector<HTMLInputElement>('#bundle-name-1')?.value).toBe('  Пробник крема  ');
        click('Сохранить состав');
        const retry = http.expectOne(put);
        expect(retry.request.body).toEqual({ items });
        retry.flush({
            status: 'success',
            data: {
                ...data,
                items: [{ ...items[0], name: 'Пенка', volume: 100 }, items[1]],
            },
        });
        fixture.detectChanges();
        expect(root.querySelector('[role=status]')?.textContent).toContain('Состав сохранён');
        expect(fixture.componentInstance.canLeave()).toBeTrue();
        click('Добавить подарок вручную');
        spyOn(window, 'confirm').and.returnValue(true);
        click('К списку наборов');
        expect(button('Утренний уход').textContent).toContain('Позиций: 2');
    }));
});
