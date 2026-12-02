import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BannerModel, homeBannerId } from '../../models/banner.model';
import { BannerSlideComponent } from './banner-slide.component';

describe('Banner slide preview', () => {
    let fixture: ComponentFixture<BannerSlideComponent>;
    const welcome: BannerModel = {
        id: homeBannerId,
        title: 'Внимание к коже.\nЗабота о себе.',
        subtitle: 'Подберём подходящий уход',
        image: 'assets/images/hero-still-life.jpg',
        buttonText: 'Каталог',
        buttonLink: '/products?sort=price',
        sortOrder: 0,
        isActive: true,
        createdAt: null,
        updatedAt: null,
    };

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [BannerSlideComponent], providers: [provideRouter([])] });
        fixture = TestBed.createComponent(BannerSlideComponent);
    });

    it('shows the unsaved photo and disables both welcome actions', () => {
        const element: HTMLElement = fixture.nativeElement;
        const blob = URL.createObjectURL(new Blob());
        try {
            fixture.componentRef.setInput('banner', welcome);
            fixture.componentRef.setInput('previewDevice', 'phone');
            fixture.componentRef.setInput('previewImage', blob);
            fixture.detectChanges();

            expect(element.querySelector('img')?.getAttribute('src')).toBe(blob);
            expect(element.querySelector('.sf-button')?.textContent?.trim()).toBe('Каталог →');
            expect(element.querySelector('.sf-text-link')?.textContent).toBe('Нужна консультация');
            expect(element.querySelector('a, button, [tabindex]')).toBeNull();
        } finally {
            URL.revokeObjectURL(blob);
        }
    });

    it('updates both welcome title lines and restores the original emphasis when reset', () => {
        const element: HTMLElement = fixture.nativeElement;
        fixture.componentRef.setInput('previewDevice', 'desktop');
        fixture.componentRef.setInput('banner', welcome);
        fixture.detectChanges();
        const heading = element.querySelector('h2')!;
        const emphasis = heading.querySelector('em')!;
        expect(emphasis.textContent).toBe('Забота о себе.');
        expect(getComputedStyle(heading).fontWeight).toBe('400');
        expect(getComputedStyle(emphasis).fontStyle).toBe('italic');

        fixture.componentRef.setInput('banner', {
            ...welcome,
            typography: { title: { color: '#334455', weight: 700, italic: false } },
        });
        fixture.detectChanges();
        for (const line of [heading, emphasis]) {
            expect(getComputedStyle(line).color).toBe('rgb(51, 68, 85)');
            expect(getComputedStyle(line).fontWeight).toBe('700');
            expect(getComputedStyle(line).fontStyle).toBe('normal');
        }

        fixture.componentRef.setInput('banner', { ...welcome, typography: {} });
        fixture.detectChanges();
        expect(getComputedStyle(heading).fontWeight).toBe('400');
        expect(getComputedStyle(emphasis).fontStyle).toBe('italic');
    });

    it('fits a usable desktop layout inside a narrow editor', () => {
        const element: HTMLElement = fixture.nativeElement;
        element.style.width = '270px';
        fixture.componentRef.setInput('previewDevice', 'desktop');
        fixture.componentRef.setInput('banner', {
            ...welcome,
            id: 'promotion',
            title: 'Профессиональные консультации',
            subtitle: 'Консультации проводит Скворцова Виктория, врач, к.м.н., практикующий косметолог',
            buttonText: 'Записаться на консультацию',
        });
        fixture.detectChanges();

        const image = element.querySelector('img')!.getBoundingClientRect();
        const action = element.querySelector('.sf-button')!.getBoundingClientRect();
        expect(image.width).toBeCloseTo(135, 0);
        expect(image.height).toBeLessThan(320);
        expect(action.height).toBeLessThan(45);
        expect(action.right).toBeLessThan(image.left);
    });

    for (const id of [homeBannerId, 'promotion']) {
        it(`places the image below the text on phones and beside it on desktops (${id === homeBannerId ? 'welcome' : 'promotion'})`, () => {
            const element: HTMLElement = fixture.nativeElement;
            element.style.width = '320px';
            fixture.componentRef.setInput('banner', { ...welcome, id, title: 'ОченьДлинныйЗаголовокБезПробелов'.repeat(4) });
            fixture.componentRef.setInput('previewDevice', 'phone');
            fixture.detectChanges();
            const heading = element.querySelector('h2')!;
            const image = element.querySelector('img')!;
            expect(image.getBoundingClientRect().top).toBeGreaterThan(heading.getBoundingClientRect().bottom);
            expect(image.getBoundingClientRect().width).toBe(320);
            expect(element.scrollWidth).toBe(element.clientWidth);

            element.style.width = '840px';
            fixture.componentRef.setInput('previewDevice', 'desktop');
            fixture.detectChanges();
            expect(image.getBoundingClientRect().left).toBeGreaterThanOrEqual(heading.getBoundingClientRect().right);
            expect(image.getBoundingClientRect().width).toBe(420);
        });
    }
});
