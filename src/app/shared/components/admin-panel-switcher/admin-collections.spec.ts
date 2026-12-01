import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { AdminPanelSwitcherComponent } from './admin-panel-switcher.component';

const api = environment.server_url;
const collectionsUrl = api + '/admin/collections';
const productsUrl = api + '/admin/promotion/products';
const cream = {
    id: '00000000-0000-4000-8000-000000000001',
    title: 'Крем',
    fullTitle: 'Увлажняющий крем',
    brandTitle: 'SkinLab',
    priceCents: 4000,
};
const serum = {
    id: '00000000-0000-4000-8000-000000000002',
    title: 'Сыворотка',
    fullTitle: '',
    brandTitle: 'SkinLab',
    priceCents: 10000,
};

describe('Collection administration', () => {
    let fixture: ComponentFixture<AdminPanelSwitcherComponent>;
    let http: HttpTestingController;
    let root: HTMLElement;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [AdminPanelSwitcherComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        fixture = TestBed.createComponent(AdminPanelSwitcherComponent);
        http = TestBed.inject(HttpTestingController);
        root = fixture.nativeElement;
        spyOn(fixture.componentInstance, 'loadData');
        spyOn(fixture.componentInstance, 'loadMaintenanceStatus');
        fixture.detectChanges();
        http.expectOne(api + '/admin/catalog-prices').flush(null, { status: 404, statusText: 'Not Found' });
    });

    afterEach(() => http.verify());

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

    function input(name: string): HTMLInputElement {
        return root.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
    }

    function enter(name: string, value: string): void {
        input(name).value = value;
        input(name).dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    it('retries a failed list request and shows the empty state', () => {
        click('Подборки');
        http.expectOne(collectionsUrl).flush(null, { status: 500, statusText: 'Server Error' });
        fixture.detectChanges();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Не удалось загрузить подборки');
        click('Повторить');
        http.expectOne(collectionsUrl).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();
        expect(root.textContent).toContain('Подборок пока нет');
    });

    it('saves an empty draft with a suggested slug and blocks its publication', () => {
        click('Подборки');
        http.expectOne(collectionsUrl).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();
        click('Создать подборку');
        enter('title', 'Летний уход');
        expect(input('slug').value).toBe('letniy-ukhod');
        expect(button('Опубликовать').disabled).toBeTrue();
        click('Опубликовать');
        http.expectNone({ method: 'POST', url: collectionsUrl });
        expect(root.querySelector('a[href^="/collections/"]')).toBeNull();
        click('Сохранить черновик');
        const draft = http.expectOne({ method: 'POST', url: collectionsUrl });
        expect(draft.request.body).toEqual({
            title: 'Летний уход',
            slug: 'letniy-ukhod',
            description: '',
            isPublished: false,
            productIds: [],
        });
        draft.flush({ status: 'success', data: { id: 'draft-id', ...draft.request.body } });
        fixture.detectChanges();
        expect(root.querySelector('a[href^="/collections/"]')).toBeNull();
        expect(root.textContent).toContain('Черновик');
    });

    it('publishes the selected products in editor order and exposes the stable public link', fakeAsync(() => {
        click('Подборки');
        http.expectOne(collectionsUrl).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();
        click('Создать подборку');
        enter('slug', 'face-care');
        enter('title', 'Ежедневный уход');
        enter('description', 'Два средства для лица');
        expect(input('slug').value).toBe('face-care');
        enter('productSearch', 'SkinLab');
        tick(300);
        http.expectOne(request => request.url === productsUrl && request.params.get('q') === 'SkinLab').flush({
            status: 'success',
            length: 2,
            data: [cream, serum],
        });
        fixture.detectChanges();
        click('Добавить «Увлажняющий крем»');
        click('Добавить «Сыворотка»');
        click('Переместить выше «Сыворотка»');
        click('Опубликовать');
        const publish = http.expectOne({ method: 'POST', url: collectionsUrl });
        expect(publish.request.body).toEqual({
            slug: 'face-care',
            title: 'Ежедневный уход',
            description: 'Два средства для лица',
            isPublished: true,
            productIds: [serum.id, cream.id],
        });
        expect(root.querySelector('a[href^="/collections/"]')).toBeNull();
        publish.flush({ status: 'success', data: { id: 'published-id', ...publish.request.body } });
        fixture.detectChanges();
        expect(root.querySelector('a[href="/collections/face-care"]')).toBeTruthy();
        const clipboard = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
        click('Скопировать ссылку «Ежедневный уход»');
        tick();
        fixture.detectChanges();
        expect(clipboard).toHaveBeenCalledOnceWith(new URL('/collections/face-care', window.location.origin).href);
        expect(root.querySelector('[role=status]')?.textContent).toContain('Ссылка скопирована');
    }));

    it('keeps the slug and product IDs when hiding an existing collection', () => {
        const collection = {
            id: 'published-id',
            slug: 'face-care',
            title: 'Ежедневный уход',
            description: '',
            productIds: [serum.id, cream.id],
            isPublished: true,
        };
        click('Подборки');
        http.expectOne(collectionsUrl).flush({ status: 'success', length: 1, data: [collection] });
        fixture.detectChanges();
        click('Редактировать «Ежедневный уход»');
        http.expectOne(request => request.url === productsUrl && request.params.get('ids') === `${serum.id},${cream.id}`).flush({
            status: 'success',
            length: 1,
            data: [cream],
        });
        fixture.detectChanges();
        expect(input('slug').readOnly).toBeTrue();
        expect(root.querySelector('ol')?.textContent).toContain('Увлажняющий крем');
        enter('title', 'Базовый уход');
        click('Скрыть с витрины');
        const hide = http.expectOne({ method: 'PUT', url: `${collectionsUrl}/${collection.id}` });
        expect(hide.request.body).toEqual({
            slug: 'face-care',
            title: 'Базовый уход',
            description: '',
            productIds: [serum.id, cream.id],
            isPublished: false,
        });
        hide.flush({ status: 'success', data: { id: collection.id, ...hide.request.body } });
        fixture.detectChanges();
        expect(root.querySelector('a[href^="/collections/"]')).toBeNull();
    });

    it('keeps edits and shows the reason when the API rejects publication', () => {
        const draft = {
            id: 'draft-id',
            slug: 'face-care',
            title: 'Ежедневный уход',
            description: '',
            productIds: [cream.id],
            isPublished: false,
        };
        click('Подборки');
        http.expectOne(collectionsUrl).flush({ status: 'success', length: 1, data: [draft] });
        fixture.detectChanges();
        click('Редактировать «Ежедневный уход»');
        http.expectOne(request => request.url === productsUrl && request.params.get('ids') === cream.id).flush({
            status: 'success',
            length: 1,
            data: [cream],
        });
        fixture.detectChanges();
        enter('title', 'Базовый уход');
        click('Опубликовать');
        http.expectOne({ method: 'PUT', url: `${collectionsUrl}/${draft.id}` }).flush(
            'Для публикации нужен хотя бы один товар из каталога',
            {
                status: 400,
                statusText: 'Bad Request',
            },
        );
        fixture.detectChanges();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Для публикации нужен хотя бы один товар из каталога');
        expect(input('title').value).toBe('Базовый уход');
        expect(root.querySelector('ol')?.textContent).toContain('Увлажняющий крем');
    });
});
