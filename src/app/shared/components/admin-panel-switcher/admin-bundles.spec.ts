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
    const uploadUrl = api + '/upload/image';
    const existingPhoto = '/images/4d10deac-bcdf-41d8-9d8b-25c1347aeb17.jpg';
    const newPhoto = '/images/498feb89-eaea-4dd0-aba4-37505febdf95.png';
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

    function selectPhoto(): void {
        const input = root.querySelector<HTMLInputElement>('#bundle-photo');
        expect(input).not.toBeNull();
        if (!input) return;
        const png = atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAIAAAUAAen63NgAAAAASUVORK5CYII=');
        const transfer = new DataTransfer();
        transfer.items.add(new File([Uint8Array.from(png, byte => byte.charCodeAt(0))], 'cover.png', { type: 'image/png' }));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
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

    it('shows a bundle summary from the list response and opens the editor on click', () => {
        const managed = {
            productId: 'managed-set',
            title: 'Утренний набор',
            image: existingPhoto,
            priceCents: 7250,
            isActive: true,
            items: [
                { variantId: 'foam', name: 'Пенка', volume: 100, quantity: 1, isGift: false },
                { variantId: 'cream', name: 'Крем', volume: 50, quantity: 2, isGift: false },
                { name: 'Пробник', quantity: 1, isGift: true },
            ],
        };
        loadBundles([managed, archived]);
        const preview = button(managed.title);
        expect(preview.querySelector('img')?.src).toBe(api + existingPhoto);
        expect(preview.textContent).toMatch(/72,50\s+BYN/);
        expect(preview.textContent).toContain('На витрине');
        expect(preview.textContent).toContain('Пенка');
        expect(preview.textContent).toContain('Крем');
        expect(preview.textContent).toContain('ещё 1');
        expect(preview.textContent).not.toContain('Пробник');
        const legacyPreview = button(archived.title);
        expect(legacyPreview.querySelector('img')?.getAttribute('src')).toBe('assets/images/products/no-image.png');
        expect(legacyPreview.textContent).not.toMatch(/BYN|На витрине|Скрыт с витрины/);

        http.expectNone(request => request.url.startsWith(bundleUrl + '/'));
        click(managed.title);
        http.expectOne({ method: 'GET', url: bundleUrl + '/' + managed.productId }).flush({ status: 'success', data: managed });
        fixture.detectChanges();
        expect(root.querySelector<HTMLInputElement>('#bundle-title')?.value).toBe(managed.title);
    });

    it('opens the bundle form directly from the list', () => {
        loadBundles([]);
        expect(root.querySelector('#bundle-product-search')).toBeNull();
        const create = Array.from(root.querySelectorAll('button')).find(control => control.textContent?.trim() === 'Новый набор');
        expect(create).toBeDefined();
        create?.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.currentModel).toBe('bundles');
        expect(root.querySelector<HTMLInputElement>('#bundle-active')?.checked).toBeTrue();
        expect(root.querySelector<HTMLInputElement>('#bundle-price-hidden')?.checked).toBeFalse();
        expect(root.querySelector('#bundle-product-search')).not.toBeNull();
        expect(Array.from(root.querySelectorAll('button')).some(control => control.textContent?.trim() === 'Удалить набор')).toBeFalse();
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
        const payload = { title: 'Утренний уход', priceCents: 7205, isActive: true, isPriceHidden: false, items };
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

    it('uploads a bundle photo once and reuses the returned path if saving the bundle fails', () => {
        const bundle = { ...archived, image: existingPhoto, isPriceHidden: true };
        loadBundles([bundle]);
        click(bundle.title);
        const detail = bundleUrl + '/' + bundle.productId;
        http.expectOne({ method: 'GET', url: detail }).flush({ status: 'success', data: bundle });
        fixture.detectChanges();
        expect(root.querySelector<HTMLImageElement>('.bundle-photo img')?.src).toBe(api + existingPhoto);
        selectPhoto();
        expect(root.querySelector<HTMLImageElement>('.bundle-photo img')?.src).toMatch(/^blob:/);
        const hidePrice = root.querySelector<HTMLInputElement>('#bundle-price-hidden');
        expect(hidePrice?.checked).toBeTrue();
        hidePrice?.click();
        fixture.detectChanges();
        http.expectNone({ method: 'POST', url: uploadUrl });
        click('Сохранить состав');
        const upload = http.expectOne({ method: 'POST', url: uploadUrl });
        expect((upload.request.body as FormData).get('file')).toEqual(jasmine.objectContaining({ name: 'cover.png', type: 'image/png' }));
        expect(fixture.componentInstance.canLeave()).toBeFalse();
        http.expectNone({ method: 'PUT', url: detail });
        upload.flush({ status: 'success', data: { path: newPhoto } });
        const save = http.expectOne({ method: 'PUT', url: detail });
        const payload = { items: [{ variantId: 'old-variant', quantity: 1, isGift: false }], image: newPhoto, isPriceHidden: false };
        expect(save.request.body).toEqual(payload);
        save.flush('Ошибка проверки состава', { status: 400, statusText: 'Bad Request' });
        fixture.detectChanges();
        expect(root.querySelector<HTMLImageElement>('.bundle-photo img')?.src).toMatch(/^blob:/);
        click('Сохранить состав');
        http.expectNone({ method: 'POST', url: uploadUrl });
        const retry = http.expectOne({ method: 'PUT', url: detail });
        expect(retry.request.body).toEqual(payload);
        retry.flush({ status: 'success', data: { ...bundle, image: newPhoto, isPriceHidden: false } });
        fixture.detectChanges();
        expect(root.querySelector<HTMLImageElement>('.bundle-photo img')?.src).toBe(api + newPhoto);
        expect(fixture.componentInstance.canLeave()).toBeTrue();
    });

    it('keeps the existing image when a failed upload is cancelled', () => {
        const bundle = { ...archived, image: existingPhoto };
        const detail = bundleUrl + '/' + bundle.productId;
        loadBundles([bundle]);
        click(bundle.title);
        http.expectOne({ method: 'GET', url: detail }).flush({ status: 'success', data: bundle });
        fixture.detectChanges();
        selectPhoto();
        click('Сохранить состав');
        http.expectOne({ method: 'POST', url: uploadUrl }).flush('ошибка', { status: 500, statusText: 'Error' });
        fixture.detectChanges();
        http.expectNone({ method: 'PUT', url: detail });
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Не удалось загрузить фото');
        click('Отменить замену фото');
        expect(root.querySelector<HTMLImageElement>('.bundle-photo img')?.src).toBe(api + existingPhoto);
        expect(button('Сохранить состав').disabled).toBeTrue();
    });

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
        const hidePrice = root.querySelector<HTMLInputElement>('#bundle-price-hidden');
        expect(hidePrice).not.toBeNull();
        hidePrice?.click();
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
            isPriceHidden: true,
            items: [{ variantId: 'old-variant', quantity: 1, isGift: false }],
        });
        save.flush({ status: 'success', data: { ...managed, isActive: false, isPriceHidden: true } });
        fixture.detectChanges();
        click('К списку наборов');
        expect(button('Набор ухода').textContent).toContain('Скрыт с витрины');
    });

    it('can cancel deleting a saved bundle, retain edits on failure, and retry', () => {
        const managed = { ...archived, productId: 'managed-set', title: 'Набор ухода', priceCents: 500, isActive: true };
        loadBundles([managed]);
        click(managed.title);
        const detail = bundleUrl + '/' + managed.productId;
        http.expectOne({ method: 'GET', url: detail }).flush({ status: 'success', data: managed });
        fixture.detectChanges();
        const confirm = spyOn(window, 'confirm').and.returnValue(false);
        click('Удалить набор');
        expect(confirm).toHaveBeenCalledWith(jasmine.stringMatching(/исчезнет с витрины/i));
        http.expectNone({ method: 'DELETE', url: detail });
        expect(root.querySelector('app-admin-bundles h1')?.textContent?.trim()).toBe(managed.title);

        enter('bundle-title', 'Новый черновик названия');
        confirm.and.returnValue(true);
        click('Удалить набор');
        const remove = http.expectOne({ method: 'DELETE', url: detail });
        expect(fixture.componentInstance.canLeave()).toBeFalse();
        expect(button('Сохранить набор').disabled).toBeTrue();
        remove.flush('ошибка', { status: 500, statusText: 'Error' });
        fixture.detectChanges();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Не удалось удалить набор');
        expect(root.querySelector<HTMLInputElement>('#bundle-title')?.value).toBe('Новый черновик названия');

        click('Удалить набор');
        http.expectOne({ method: 'DELETE', url: detail }).flush(null, { status: 204, statusText: 'No Content' });
        fixture.detectChanges();
        expect(root.querySelector('app-admin-bundles h1')?.textContent?.trim()).toBe('Наборы');
        expect(root.textContent).not.toContain(managed.title);
        expect(fixture.componentInstance.canLeave()).toBeTrue();
    });

    it('describes what deleting a legacy bundle means for its product card', () => {
        loadBundles();
        click(archived.title);
        const detail = bundleUrl + '/' + archived.productId;
        http.expectOne({ method: 'GET', url: detail }).flush({ status: 'success', data: archived });
        fixture.detectChanges();
        const confirm = spyOn(window, 'confirm').and.returnValue(false);
        click('Удалить набор');
        expect(confirm).toHaveBeenCalledWith(jasmine.stringMatching(/Карточка товара, фото и цены сохранятся/));
        http.expectNone({ method: 'DELETE', url: detail });
    });
});
