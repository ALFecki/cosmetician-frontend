import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { BannerModel, homeBannerId } from '../../models/banner.model';
import { AdminPanelSwitcherComponent } from './admin-panel-switcher.component';

describe('Banner administration', () => {
    const url = environment.server_url + '/admin/banner';
    const uploadUrl = environment.server_url + '/upload/image';
    const welcome: BannerModel = {
        id: homeBannerId,
        title: 'Внимание к коже.\nЗабота о себе.',
        subtitle: 'Описание',
        image: 'assets/images/hero-still-life.jpg',
        buttonText: 'Найти свой уход',
        buttonLink: '/products',
        sortOrder: 0,
        isActive: true,
        createdAt: null,
        updatedAt: null,
    };
    const second: BannerModel = {
        ...welcome,
        id: '98af7749-908a-418e-945d-11e8873d3cc8',
        title: 'Летний уход',
        sortOrder: 4,
        isActive: false,
    };
    const titles = ['Внимание к коже. Забота о себе.', second.title];
    let fixture: ComponentFixture<AdminPanelSwitcherComponent>;
    let http: HttpTestingController;
    let root: HTMLElement;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [AdminPanelSwitcherComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
        });
        fixture = TestBed.createComponent(AdminPanelSwitcherComponent);
        http = TestBed.inject(HttpTestingController);
        root = fixture.nativeElement;
        spyOn(fixture.componentInstance, 'loadMaintenanceStatus');
        fixture.componentInstance.currentModel = 'banners';
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    function load(banners = [welcome, second]): void {
        http.expectOne({ method: 'GET', url }).flush({ status: 'success', length: banners.length, data: banners });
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

    function input<T extends HTMLElement>(id: string): T {
        const control = root.querySelector<T>(`#${id}`);
        expect(control).withContext(id).not.toBeNull();
        return control!;
    }

    function enter(id: string, value: string): void {
        const control = input<HTMLInputElement>(id);
        control.value = value;
        control.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    function chooseFile(file: File): void {
        const control = input<HTMLInputElement>('banner-image');
        const data = new DataTransfer();
        data.items.add(file);
        control.files = data.files;
        control.dispatchEvent(new Event('change'));
        fixture.detectChanges();
    }

    async function whenImageChanges(check: () => boolean): Promise<void> {
        for (let attempt = 0; attempt < 60; attempt++) {
            fixture.detectChanges();
            if (check()) return;
            await new Promise(resolve => setTimeout(resolve, 10));
        }
        throw new Error('Image did not reach expected state');
    }

    function listTitles(): string[] {
        return Array.from(root.querySelectorAll('.banner-list .banner-title'), element => element.textContent?.trim() || '');
    }

    it('saves the full order in one request and can discard local moves', () => {
        load();
        expect(listTitles()).toEqual(titles);
        expect(root.querySelector('.banner-list')?.textContent).toContain('Скрыт');
        expect(root.querySelector('.banner-list')?.textContent).toContain('На главной');
        expect(root.querySelectorAll('.banner-list img').length).toBe(2);
        click(`Выше: ${second.title}`);
        expect(listTitles()).toEqual([...titles].reverse());
        http.expectNone(() => true);
        click('Отменить порядок');
        expect(listTitles()).toEqual(titles);
        click(`Выше: ${second.title}`);
        spyOn(window, 'confirm').and.returnValue(false);
        expect(fixture.componentInstance.canLeave()).toBeFalse();
        click('Сохранить порядок');
        const save = http.expectOne({ method: 'PATCH', url: `${url}/order` });
        expect(save.request.body).toEqual({ orderedIds: [second.id, homeBannerId] });
        save.flush({
            status: 'success',
            length: 2,
            data: [
                { ...second, sortOrder: 0 },
                { ...welcome, sortOrder: 1 },
            ],
        });
        fixture.detectChanges();
        expect(listTitles()).toEqual([...titles].reverse());
        expect(fixture.componentInstance.canLeave()).toBeTrue();
        expect(root.querySelector('[role=status]')?.textContent).toContain('Порядок сохранён');
    });

    it('keeps multiline welcome content editable, hides it and protects it from deletion', fakeAsync(() => {
        load();
        click(`Редактировать: ${titles[0]}`);
        expect(input<HTMLTextAreaElement>('banner-title').value).toBe(welcome.title);
        expect(Array.from(root.querySelectorAll('button')).some(control => control.textContent?.trim() === 'Удалить баннер')).toBeFalse();
        enter('banner-title', 'Новый заголовок\nНовый акцент');
        input<HTMLInputElement>('banner-active').click();
        fixture.detectChanges();
        click('Сохранить баннер');
        const save = http.expectOne({ method: 'PATCH', url: `${url}/${homeBannerId}` });
        expect(save.request.body.title).toBe('Новый заголовок\nНовый акцент');
        expect(save.request.body.isActive).toBeFalse();
        expect(save.request.body.sortOrder).toBeUndefined();
        save.flush({ status: 'success', data: { ...welcome, ...save.request.body } });
        flushMicrotasks();
        fixture.detectChanges();
        expect(listTitles()[0]).toBe('Новый заголовок Новый акцент');
    }));

    it('preserves hidden status, saves cleared fields and retains changes on API failure', fakeAsync(() => {
        load();
        click(`Редактировать: ${second.title}`);
        enter('banner-subtitle', '');
        enter('banner-button-text', '');
        enter('banner-button-link', '');
        click('Сохранить баннер');
        const save = http.expectOne({ method: 'PATCH', url: `${url}/${second.id}` });
        expect(save.request.body).toEqual({ title: second.title, subtitle: '', buttonText: '', buttonLink: '', isActive: false });
        save.flush('Укажите и текст, и ссылку кнопки', { status: 400, statusText: 'Bad Request' });
        flushMicrotasks();
        fixture.detectChanges();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Укажите и текст, и ссылку кнопки');
        const confirm = spyOn(window, 'confirm').and.returnValue(false);
        fixture.componentInstance.switchModel('clients');
        expect(confirm).toHaveBeenCalled();
        expect(input<HTMLInputElement>('banner-button-text').value).toBe('');
    }));

    it('requires an image and uploads the previewed image when saving a new hidden banner at the end', async () => {
        load();
        click('Новый баннер');
        expect(button('Сохранить баннер').disabled).toBeTrue();
        chooseFile(new File(['not an image'], 'bad.txt', { type: 'text/plain' }));
        expect(root.querySelector('[role=alert]')?.textContent).toContain('JPEG');
        click('Сохранить баннер');
        http.expectNone(() => true);

        enter('banner-title', 'Новый баннер');
        const content = atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRQQAAAAASUVORK5CYII=');
        const file = new File([Uint8Array.from(content, char => char.charCodeAt(0))], 'new.png', { type: 'image/png' });
        chooseFile(file);
        expect(root.querySelector('app-banner-slide img')?.getAttribute('src')).toMatch(/^blob:/);
        expect(root.querySelector('app-banner-slide')?.textContent).toContain('Новый баннер');
        click('Телефон');
        expect(button('Телефон').getAttribute('aria-pressed')).toBe('true');
        click('Отменить замену изображения');
        expect(button('Сохранить баннер').disabled).toBeTrue();
        chooseFile(file);
        await whenImageChanges(() => !button('Сохранить баннер').disabled);
        click('Сохранить баннер');
        const upload = http.expectOne({ method: 'POST', url: uploadUrl });
        expect(upload.request.body.get('file')).toBe(file);
        upload.flush({ status: 'success', data: { path: '/images/new.png' } });
        await new Promise(resolve => setTimeout(resolve, 0));
        const save = http.expectOne({ method: 'POST', url });
        expect(save.request.body.image).toBe('/images/new.png');
        expect(save.request.body.isActive).toBeFalse();
        expect(save.request.body.sortOrder).toBe(5);
        save.flush({ status: 'success', data: { ...second, ...save.request.body, id: '66e362b8-2095-48a5-b757-2b8aeca5843c' } });
        await new Promise(resolve => setTimeout(resolve, 0));
        fixture.detectChanges();
        expect(listTitles()).toEqual([...titles, 'Новый баннер']);
    });

    it('blocks saving a corrupt image with a supported file type', async () => {
        load();
        click('Новый баннер');
        const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        chooseFile(new File([signature], 'truncated.png', { type: 'image/png' }));
        expect(button('Сохранить баннер').disabled).toBeTrue();
        await expectAsync(whenImageChanges(() => !!root.querySelector('[role=alert]'))).toBeResolved();
        expect(root.querySelector('[role=alert]')?.textContent).toContain('Не удалось прочитать изображение');
        click('Сохранить баннер');
        http.expectNone(() => true);
    });

    it('applies typography in the shared preview and sends an empty object to reset it', fakeAsync(() => {
        load([{ ...welcome, typography: { title: { color: '#663399', italic: false } } }, second]);
        click(`Редактировать: ${titles[0]}`);
        enter('banner-color', '#ff0055');
        const heading = root.querySelector<HTMLElement>('app-banner-slide h1, app-banner-slide h2');
        expect(heading && getComputedStyle(heading).color).toBe('rgb(255, 0, 85)');
        click('Вернуть стандартное оформление');
        expect(heading && getComputedStyle(heading).color).not.toBe('rgb(255, 0, 85)');
        click('Сохранить баннер');
        const save = http.expectOne({ method: 'PATCH', url: `${url}/${homeBannerId}` });
        expect(save.request.body.typography).toEqual({});
        save.flush({ status: 'success', data: welcome });
        flushMicrotasks();
        fixture.detectChanges();
    }));

    it('asks before deleting a banner', () => {
        load();
        click(`Редактировать: ${second.title}`);
        const confirm = spyOn(window, 'confirm').and.returnValue(false);
        click('Удалить баннер');
        http.expectNone(() => true);
        confirm.and.returnValue(true);
        click('Удалить баннер');
        http.expectOne({ method: 'DELETE', url: `${url}/${second.id}` }).flush({ status: 'success', data: second });
        fixture.detectChanges();
        expect(listTitles()).toEqual([titles[0]]);
    });
});

describe('Article administration', () => {
    const url = environment.server_url + '/admin/articles';
    const publicUrl = environment.server_url + '/articles';
    const first = { id: 'db3f1dd6-abca-4eb3-955a-0e459607ae28', title: 'Первая', summary: '', publishedAt: null };
    const second = { id: 'f08b50cd-cce0-4567-9f60-f8d38dcb0f42', title: 'Вторая', summary: '', publishedAt: null };
    let fixture: ComponentFixture<AdminPanelSwitcherComponent>;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [AdminPanelSwitcherComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
        });
        fixture = TestBed.createComponent(AdminPanelSwitcherComponent);
        spyOn(fixture.componentInstance, 'loadData');
        spyOn(fixture.componentInstance, 'loadMaintenanceStatus');
        fixture.detectChanges();
        http = TestBed.inject(HttpTestingController);
        http.expectOne(environment.server_url + '/admin/catalog-prices').flush({ status: 'success', data: { enabled: false } });
    });

    afterEach(() => http.verify());

    function click(label: string) {
        const buttons: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('button');
        const button = Array.from(buttons).find(control => control.textContent?.trim() === label);
        expect(button).withContext(label).toBeDefined();
        button?.click();
        fixture.detectChanges();
    }

    function enter(label: string, value: string) {
        const control = labeledControl<HTMLInputElement | HTMLTextAreaElement>(label)!;
        control.value = value;
        control.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    function labeledControl<T extends HTMLElement>(label: string): T | undefined {
        const labels: NodeListOf<HTMLLabelElement> = fixture.nativeElement.querySelectorAll('label');
        return Array.from(labels).find(element => element.textContent?.trim() === label)?.control as T | undefined;
    }

    it('shows article covers and statuses and still opens the selected article', () => {
        const source = '/images/00000000-0000-4000-8000-000000000001.jpg';
        const published = {
            ...first,
            summary: 'Короткое описание статьи',
            coverImage: { image: source, alt: 'Фотография средства' },
            publishedAt: '2026-11-23T12:00:00Z',
            featuredPosition: 1,
        };
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 2, data: [published, second] });
        fixture.detectChanges();
        const rows: NodeListOf<HTMLElement> = fixture.nativeElement.querySelectorAll('.article-list > li');
        const thumbnail = rows[0].querySelector('img');
        expect(thumbnail?.getAttribute('src')).toBe(environment.server_url + source);
        expect(rows[0].textContent).toContain(published.summary);
        expect(rows[0].textContent).toContain('Опубликована');
        expect(rows[0].textContent).toContain('23.11.2026');
        expect(rows[0].textContent).toContain('На главной');
        expect(rows[1].textContent).toContain('Черновик');
        expect(rows[1].textContent).toContain('Без обложки');
        expect(rows[1].querySelector('img')).toBeNull();

        thumbnail?.dispatchEvent(new Event('error'));
        expect(thumbnail?.hidden).toBeTrue();
        click('Первая');
        http.expectOne(url + '/' + first.id).flush({ status: 'success', data: { ...published, body: 'Текст' } });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('#article-title')?.value).toBe(first.title);
    });

    function upload(label: string, path: string) {
        const control = labeledControl<HTMLInputElement>(label);
        expect(control).withContext(label).toBeDefined();
        if (!control) return;
        const transfer = new DataTransfer();
        transfer.items.add(new File(['image'], 'photo.png', { type: 'image/png' }));
        control.files = transfer.files;
        control.dispatchEvent(new Event('change'));
        const request = http.expectOne(environment.server_url + '/upload/image');
        expect(request.request.method).toBe('POST');
        expect(request.request.body.get('file').name).toBe('photo.png');
        request.flush({ status: 'success', data: { path } });
        fixture.detectChanges();
    }

    it('publishes the selected draft and removes only its publication', () => {
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 2, data: [first, second] });
        fixture.detectChanges();
        click('Вторая');
        const body = 'Абзац\nЕщё один абзац';
        http.expectOne(`${url}/${second.id}`).flush({ status: 'success', data: { ...second, body } });
        fixture.detectChanges();

        click('Опубликовать');
        const publishing = http.expectOne(`${url}/${second.id}`);
        expect(publishing.request.method).toBe('PUT');
        expect(publishing.request.body).toEqual({ title: 'Вторая', summary: '', body, isPublished: true });
        const published = { ...second, publishedAt: '2026-11-23T10:00:00Z', body };
        publishing.flush({ status: 'success', data: published });
        http.expectOne(publicUrl).flush({ status: 'success', length: 1, data: [published] });
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('input[type="checkbox"]')).toBeNull();
        click('Вторая');
        http.expectOne(`${url}/${second.id}`).flush({ status: 'success', data: published });
        fixture.detectChanges();
        click('Снять с публикации');
        const unpublishing = http.expectOne(`${url}/${second.id}`);
        expect(unpublishing.request.method).toBe('PUT');
        expect(unpublishing.request.body).toEqual({ title: 'Вторая', summary: '', body, isPublished: false });
        unpublishing.flush({ status: 'success', data: { ...second, body } });
        http.expectOne(publicUrl).flush({ status: 'success', length: 0, data: [] });
    });

    it('keeps a new draft in the editor if saving fails', () => {
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();
        click('Новая статья');
        enter('Заголовок', '  Черновик  ');

        click('Сохранить черновик');
        const saving = http.expectOne(url);
        expect(saving.request.method).toBe('POST');
        expect(saving.request.body).toEqual({ title: 'Черновик', summary: '', body: '', isPublished: false });
        saving.flush('Error', { status: 500, statusText: 'API failure' });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('input').value).toBe('  Черновик  ');
        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
        http.expectNone(publicUrl);
    });

    it('uploads a cover and preserves text order and photo placement through edits and removal', () => {
        const coverImage = { image: '/images/00000000-0000-4000-8000-000000000001.jpg', alt: 'Обложка' };
        const oldImage = { image: '/images/00000000-0000-4000-8000-000000000002.png', alt: 'Старая иллюстрация', afterParagraph: 1 };
        const image = '/images/00000000-0000-4000-8000-000000000003.png';
        const article = {
            ...first,
            coverImage: null,
            featuredPosition: null,
            body: 'Первый абзац\r\n\u0085\r\n\uFEFF\nСледующий\nПоследний',
            bodyImages: [oldImage],
        };
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 1, data: [article] });
        fixture.detectChanges();
        click('Первая');
        http.expectOne(`${url}/${article.id}`).flush({ status: 'success', data: article });
        fixture.detectChanges();

        upload('Загрузить обложку', coverImage.image);
        enter('Описание обложки', coverImage.alt);
        click('Удалить иллюстрацию');
        const text = fixture.nativeElement.querySelector('textarea[id="article-body"]') as HTMLTextAreaElement;
        expect(text.value).toBe('Первый абзац\n\u0085\n\uFEFF\nСледующий\nПоследний');
        click('Добавить иллюстрацию');
        const placement = labeledControl<HTMLSelectElement>('Вставить после');
        expect(placement).toBeDefined();
        if (!placement) return;
        expect(placement.options.length).toBe(5);
        expect(placement.selectedIndex).toBe(4);
        expect(placement.options[3].textContent).toContain('Следующий');
        placement.selectedIndex = 3;
        placement.dispatchEvent(new Event('change'));
        upload('Выбрать файл', image);
        enter('Описание иллюстрации', 'Как нанести крем');
        enter('Подпись к иллюстрации', 'Дневной уход');
        enter('Текст после иллюстрации 1', 'Новый последний абзац');
        click('Сохранить черновик');
        const save = http.expectOne(`${url}/${article.id}`);
        const bodyImages = [{ image, alt: 'Как нанести крем', caption: 'Дневной уход', afterParagraph: 3 }];
        expect(save.request.body).toEqual({
            title: 'Первая',
            summary: '',
            body: 'Первый абзац\r\n\u0085\r\n\uFEFF\nСледующий\nНовый последний абзац',
            isPublished: false,
            media: { coverImage, bodyImages },
        });
        const updated = { ...article, coverImage, bodyImages, body: save.request.body.body };
        save.flush({ status: 'success', data: updated });
        http.expectOne(publicUrl).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();

        click('Первая');
        http.expectOne(`${url}/${article.id}`).flush({ status: 'success', data: updated });
        fixture.detectChanges();
        click('Удалить обложку');
        click('Сохранить черновик');
        const removal = http.expectOne(`${url}/${article.id}`);
        expect(removal.request.body.media).toEqual({ coverImage: null, bodyImages });
        expect(removal.request.body.body).toBe(updated.body);
        removal.flush({ status: 'success', data: { ...updated, coverImage: null } });
        http.expectOne(publicUrl).flush({ status: 'success', length: 0, data: [] });
    });

    it('previews unsaved text and an inline photo in reader order and resumes editing', () => {
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();
        click('Новая статья');
        enter('Заголовок', 'Новый заголовок');
        enter('Краткое описание', 'Краткое описание статьи');
        enter('Текст статьи', 'Первый абзац\n\nВторой абзац');
        click('Предпросмотр');
        const reader: HTMLElement | null = fixture.nativeElement.querySelector('app-article-content article');
        expect(reader).toBeTruthy();
        if (!reader) return;
        expect(reader.querySelector('h1')?.textContent).toBe('Новый заголовок');
        expect(reader.textContent).toContain('Краткое описание статьи');
        click('Вернуться к редактированию');
        click('Добавить иллюстрацию');
        const placement = labeledControl<HTMLSelectElement>('Вставить после')!;
        placement.selectedIndex = 1;
        placement.dispatchEvent(new Event('change'));
        upload('Выбрать файл', '/images/00000000-0000-4000-8000-000000000004.png');
        enter('Описание иллюстрации', 'Флакон крема');
        enter('Подпись к иллюстрации', 'Дневной уход');
        click('Предпросмотр');
        const content: HTMLElement = fixture.nativeElement.querySelector('app-article-content article');
        const paragraphs = Array.from(content.querySelectorAll('p')).slice(-2);
        const figure = content.querySelector('figure')!;
        expect(paragraphs.map(paragraph => paragraph.textContent)).toEqual(['Первый абзац', 'Второй абзац']);
        expect(paragraphs[0].nextElementSibling).toBe(figure);
        expect(figure.nextElementSibling).toBe(paragraphs[1]);
        expect(figure.querySelector('img')?.alt).toBe('Флакон крема');
        expect(figure.querySelector('img')?.getAttribute('src')).toContain('/images/00000000-0000-4000-8000-000000000004.png');
        expect(figure.querySelector('figcaption')?.textContent).toBe('Дневной уход');
        http.expectNone(() => true);

        click('Редактор');
        expect(labeledControl<HTMLInputElement>('Заголовок')?.value).toBe('Новый заголовок');
        expect(labeledControl<HTMLTextAreaElement>('Текст после иллюстрации 1')?.value).toBe('\nВторой абзац');
        expect(labeledControl<HTMLInputElement>('Подпись к иллюстрации')?.value).toBe('Дневной уход');
        expect(fixture.nativeElement.querySelector('app-article-content')).toBeNull();
    });

    it('requires choosing the insertion position again when the paragraphs change', () => {
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();
        click('Новая статья');
        enter('Текст статьи', 'Первый\nВторой');
        click('Добавить иллюстрацию');
        const placement = labeledControl<HTMLSelectElement>('Вставить после')!;
        expect(placement.selectedOptions[0].textContent).toContain('Второй');

        enter('Текст статьи', 'Новый\nПервый\nВторой');
        expect(placement.selectedOptions[0]?.textContent).toContain('Выберите позицию');
        const file = labeledControl<HTMLInputElement>('Выбрать файл')!;
        expect(file.disabled).toBeTrue();

        placement.selectedIndex = Array.from(placement.options).findIndex(option => option.textContent?.trim() === '3. Второй');
        placement.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(file.disabled).toBeFalse();
    });

    it('keeps the original body bytes when editing image metadata and removing an illustration', () => {
        const body = ' \r\nПервый абзац\r\nВторой абзац\r\n  ';
        const bodyImage = { image: '/images/00000000-0000-4000-8000-000000000001.jpg', alt: 'Иллюстрация', afterParagraph: 1 };
        const article = { ...first, body, coverImage: null, bodyImages: [bodyImage], featuredPosition: null };
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 1, data: [article] });
        fixture.detectChanges();

        click('Первая');
        http.expectOne(`${url}/${article.id}`).flush({ status: 'success', data: article });
        fixture.detectChanges();
        enter('Подпись к иллюстрации', 'Новая подпись');
        click('Сохранить черновик');
        const update = http.expectOne(`${url}/${article.id}`);
        const updated = { ...article, bodyImages: [{ ...bodyImage, caption: 'Новая подпись' }] };
        expect(update.request.body.body).toBe(body);
        expect(update.request.body.media).toEqual({ coverImage: null, bodyImages: updated.bodyImages });
        update.flush({ status: 'success', data: updated });
        http.expectOne(publicUrl).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();

        click('Первая');
        http.expectOne(`${url}/${article.id}`).flush({ status: 'success', data: updated });
        fixture.detectChanges();
        click('Удалить иллюстрацию');
        click('Сохранить черновик');
        const removal = http.expectOne(`${url}/${article.id}`);
        expect(removal.request.body.body).toBe(body);
        expect(removal.request.body.media).toEqual({ coverImage: null, bodyImages: [] });
        removal.flush({ status: 'success', data: { ...article, bodyImages: [] } });
        http.expectOne(publicUrl).flush({ status: 'success', length: 0, data: [] });
    });

    it('rejects publication when the existing body contains only whitespace', () => {
        const body = ' \r\n\u0085 ';
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 1, data: [first] });
        fixture.detectChanges();
        click('Первая');
        http.expectOne(`${url}/${first.id}`).flush({ status: 'success', data: { ...first, body } });
        fixture.detectChanges();

        click('Опубликовать');
        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
        http.expectNone(`${url}/${first.id}`);
    });

    for (const legacyList of [false, true]) {
        it(`hides media uploads after a legacy response from ${legacyList ? 'the list' : 'article details'}`, () => {
            const coverSelector = '#article-cover-upload';
            click('Статьи');
            const listItem = legacyList ? first : { ...first, coverImage: null, featuredPosition: null };
            http.expectOne(url).flush({ status: 'success', length: 1, data: [listItem] });
            fixture.detectChanges();
            if (legacyList) {
                click('Новая статья');
            } else {
                click('Первая');
                http.expectOne(`${url}/${first.id}`).flush({ status: 'success', data: { ...first, body: 'Текст' } });
                fixture.detectChanges();
            }
            expect(fixture.nativeElement.querySelector(coverSelector)).toBeNull();
            const addIllustration: NodeListOf<HTMLButtonElement> = fixture.nativeElement.querySelectorAll('button');
            expect(Array.from(addIllustration).some(button => button.textContent?.trim() === 'Добавить иллюстрацию')).toBeFalse();
        });
    }

    it('reloads the selection after a featured article is removed by another editor', () => {
        const date = '2026-11-23T10:00:00Z';
        const existing = { ...first, publishedAt: date, coverImage: null, featuredPosition: 1 };
        const removed = { ...second, publishedAt: date, coverImage: null, featuredPosition: null };
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 2, data: [existing, removed] });
        fixture.detectChanges();
        const choices: NodeListOf<HTMLInputElement> = fixture.nativeElement.querySelectorAll('input[type="checkbox"]');
        choices[1].click();
        fixture.detectChanges();
        click('Сохранить подборку');
        http.expectOne(url + '/featured').flush('Invalid article', { status: 400, statusText: 'Bad Request' });
        http.expectOne(url).flush({ status: 'success', length: 1, data: [existing] });
        fixture.detectChanges();
        const remaining: NodeListOf<HTMLInputElement> = fixture.nativeElement.querySelectorAll('input[type="checkbox"]');
        expect(remaining.length).toBe(1);
        expect(remaining[0].checked).toBeTrue();
        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
        http.expectNone(publicUrl);
    });

    it('hides the selection when the API rolls back while the article list is open', () => {
        const article = { ...first, publishedAt: '2026-11-23T10:00:00Z' };
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: 1, data: [{ ...article, coverImage: null, featuredPosition: null }] });
        fixture.detectChanges();
        const choice: HTMLInputElement = fixture.nativeElement.querySelector('input[type="checkbox"]');
        choice.click();
        fixture.detectChanges();
        click('Сохранить подборку');
        http.expectOne(url + '/featured').flush('Not found', { status: 404, statusText: 'Not Found' });
        http.expectOne(url).flush({ status: 'success', length: 1, data: [article] });
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('#admin-featured-heading')).toBeNull();
        expect(fixture.nativeElement.querySelector('.article-list')?.textContent).toContain(article.title);
        http.expectNone(publicUrl);
    });

    it('saves no more than three published articles in selection order and can clear them', () => {
        const date = '2026-11-23T10:00:00Z';
        const thirdId = '90ba97b2-c1ff-477b-a99f-8a650b0db8a0';
        const items = [
            { ...first, publishedAt: date, featuredPosition: null, coverImage: null },
            { ...second, publishedAt: date, featuredPosition: null, coverImage: null },
            { ...first, id: thirdId, title: 'Третья', publishedAt: date, featuredPosition: null, coverImage: null },
            {
                ...first,
                id: '64882815-e06e-4bb1-8b53-f4029d9fdb4e',
                title: 'Четвёртая',
                publishedAt: date,
                featuredPosition: null,
                coverImage: null,
            },
            { ...first, id: 'ec174ca5-cb36-45d0-86ed-7a59e521cfef', title: 'Черновик', featuredPosition: null, coverImage: null },
        ];
        click('Статьи');
        http.expectOne(url).flush({ status: 'success', length: items.length, data: items });
        fixture.detectChanges();
        const selection = Array.from(fixture.nativeElement.querySelectorAll('input[type="checkbox"]')) as HTMLInputElement[];
        expect(selection.length).toBe(4);
        for (const index of [2, 0, 1]) {
            selection[index].click();
            fixture.detectChanges();
        }
        expect(selection[3].disabled).toBeTrue();
        click('Сохранить подборку');
        const update = http.expectOne(url + '/featured');
        expect(update.request.method).toBe('PUT');
        expect(update.request.body).toEqual({ ids: [thirdId, first.id, second.id] });
        update.flush({ status: 'success', data: update.request.body });
        http.expectOne(publicUrl).flush({ status: 'success', length: 0, data: [] });
        fixture.detectChanges();

        for (const index of [2, 0, 1]) {
            selection[index].click();
            fixture.detectChanges();
        }
        click('Сохранить подборку');
        const clear = http.expectOne(url + '/featured');
        expect(clear.request.body).toEqual({ ids: [] });
        clear.flush({ status: 'success', data: { ids: [] } });
        http.expectOne(publicUrl).flush({ status: 'success', length: 0, data: [] });
    });
});
