import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { AdminBundle } from '../../services/admin-bundle.service';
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
        fixture = TestBed.createComponent(AdminPanelSwitcherComponent);
        http = TestBed.inject(HttpTestingController);
        root = fixture.nativeElement;
        spyOn(fixture.componentInstance, 'loadMaintenanceStatus');
        fixture.componentInstance.currentModel = 'bundles';
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    function loadBundles(data: AdminBundle[] = [archived]): void {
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

    it('opens the bundle form directly from the list', () => {
        loadBundles([]);
        expect(root.querySelector('#bundle-product-search')).toBeNull();
        const create = Array.from(root.querySelectorAll('button')).find(control => control.textContent?.trim() === 'Новый набор');
        expect(create).toBeDefined();
        create?.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.currentModel).toBe('bundles');
        expect(root.querySelector<HTMLInputElement>('#bundle-active')?.checked).toBeTrue();
        expect(root.querySelector('#bundle-product-search')).not.toBeNull();
    });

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

    it('creates a bundle from existing products using the same address when retrying', fakeAsync(() => {
        loadBundles([]);
        click('Новый набор');
        enter('bundle-title', '  Утренний уход  ');
        enter('bundle-price', '72,05');
        expect(button('Сохранить набор').disabled).toBeTrue();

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
        expect(button('Сохранить набор').disabled).toBeTrue();
        enter('bundle-quantity-1', '1');
        enter('bundle-price', '0');
        expect(button('Сохранить набор').disabled).toBeTrue();
        enter('bundle-price', '72,005');
        expect(button('Сохранить набор').disabled).toBeTrue();
        enter('bundle-price', '72,05');
        click('Сохранить набор');
        const save = http.expectOne(request => request.method === 'PUT' && request.url.startsWith(bundleUrl + '/'));
        const productId = save.request.url.slice(bundleUrl.length + 1);
        expect(productId).toMatch(/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/);
        http.expectNone(request => request.method === 'POST');
        const items = [
            { variantId: 'large', quantity: 2, isGift: false },
            { name: 'Пробник крема', quantity: 1, isGift: true },
        ];
        const payload = { title: 'Утренний уход', priceCents: 7205, isActive: true, items };
        expect(save.request.body).toEqual(payload);
        save.flush('Ошибка проверки состава', { status: 400, statusText: 'Bad Request' });
        fixture.detectChanges();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Ошибка проверки состава');
        expect(root.querySelector<HTMLInputElement>('#bundle-name-1')?.value).toBe('  Пробник крема  ');
        click('Сохранить набор');
        const retry = http.expectOne({ method: 'PUT', url: save.request.url });
        expect(retry.request.body).toEqual(payload);
        retry.flush({
            status: 'success',
            data: {
                ...payload,
                productId,
                items: [{ ...items[0], name: 'Пенка', volume: 100 }, items[1]],
            },
        });
        fixture.detectChanges();
        expect(root.querySelector('[role=status]')?.textContent).toContain('Набор сохранён');
        expect(fixture.componentInstance.canLeave()).toBeTrue();
        click('Добавить подарок вручную');
        spyOn(window, 'confirm').and.returnValue(true);
        click('К списку наборов');
        expect(button('Утренний уход').textContent).toContain('Позиций: 2');
    }));

    it('updates visibility for a saved bundle and requires a paid catalogue variant', () => {
        const managed = { ...archived, productId: 'managed-set', title: 'Набор ухода', priceCents: 55, isActive: true };
        loadBundles([managed]);
        click('Набор ухода');
        const detail = bundleUrl + '/managed-set';
        http.expectOne({ method: 'GET', url: detail }).flush({ status: 'success', data: managed });
        fixture.detectChanges();
        expect(root.querySelector<HTMLInputElement>('#bundle-title')?.value).toBe('Набор ухода');
        expect(root.querySelector<HTMLInputElement>('#bundle-price')?.value).toBe('0.55');
        const active = root.querySelector<HTMLInputElement>('#bundle-active')!;
        const gift = root.querySelector<HTMLInputElement>('.item-row input[type=checkbox]')!;
        gift.click();
        active.click();
        fixture.detectChanges();
        expect(button('Сохранить набор').disabled).toBeTrue();
        gift.click();
        fixture.detectChanges();
        click('Сохранить набор');
        const save = http.expectOne({ method: 'PUT', url: detail });
        expect(save.request.body).toEqual({
            title: 'Набор ухода',
            priceCents: 55,
            isActive: false,
            items: [{ variantId: 'old-variant', quantity: 1, isGift: false }],
        });
        save.flush({ status: 'success', data: { ...managed, isActive: false } });
        fixture.detectChanges();
        click('К списку наборов');
        expect(button('Набор ухода').textContent).toContain('Скрыт с витрины');
    });
});
