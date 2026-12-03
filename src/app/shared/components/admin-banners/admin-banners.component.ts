import { AdminListPage, AdminPaginationComponent } from '../admin-pagination/admin-pagination.component';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, Injector, OnDestroy, OnInit, afterNextRender, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BannerInput, BannerModel, BannerTextPart, BannerTextStyle, BannerTypography, homeBannerId } from '../../models/banner.model';
import { BannerService } from '../../services/banner.service';
import { ImageUrlPipe } from '../../utils/image-url.pipe';
import { BannerSlideComponent } from '../banner-slide/banner-slide.component';

const imageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const maxImageBytes = 50 * 1024 * 1024;
const maxSortOrder = 10000;
const hexColor = /^#[0-9a-f]{6}$/i;

@Component({
    selector: 'app-admin-banners',
    imports: [AdminPaginationComponent, BannerSlideComponent, ImageUrlPipe, ReactiveFormsModule],
    templateUrl: './admin-banners.component.html',
    styleUrl: './admin-banners.component.scss',
})
export class AdminBannersComponent implements OnInit, OnDestroy {
    readonly listPage = new AdminListPage();

    private readonly api = inject(BannerService);
    private readonly forms = inject(FormBuilder).nonNullable;
    private readonly destroyRef = inject(DestroyRef);
    private readonly injector = inject(Injector);
    private readonly listHeading = viewChild<ElementRef<HTMLHeadingElement>>('listHeading');
    private readonly editorHeading = viewChild<ElementRef<HTMLHeadingElement>>('editorHeading');

    readonly welcomeId = homeBannerId;
    readonly allowedImages = imageTypes.join(',');
    readonly textParts: { key: BannerTextPart; label: string }[] = [
        { key: 'title', label: 'Заголовок' },
        { key: 'subtitle', label: 'Подпись' },
        { key: 'button', label: 'Кнопка' },
    ];
    readonly typographyForm = this.forms.group({
        title: this.textStyleForm(),
        subtitle: this.textStyleForm(),
        button: this.textStyleForm(),
    });
    readonly form = this.forms.group({
        title: '',
        subtitle: '',
        buttonText: '',
        buttonLink: '',
        isActive: false,
        typography: this.typographyForm,
    });

    banners: BannerModel[] | null = null;
    editing: BannerModel | null = null;
    editorOpen = false;
    selectedPart: BannerTextPart = 'title';
    previewDevice: 'phone' | 'desktop' = 'desktop';
    previewImage: string | null = null;
    loading = false;
    saving = false;
    orderError = false;
    error = '';
    imageError = '';
    checkingImage = false;
    feedback = '';

    private savedBanners: BannerModel[] = [];
    private selectedFile: File | null = null;

    ngOnInit(): void {
        this.load();
    }

    ngOnDestroy(): void {
        this.releasePreviewImage();
    }

    get orderChanged(): boolean {
        return this.banners?.some((banner, index) => banner.id !== this.savedBanners[index]?.id) ?? false;
    }

    get needsOrderNormalization(): boolean {
        return this.savedBanners.some(banner => banner.sortOrder >= maxSortOrder);
    }

    get canNormalizeOrder(): boolean {
        return this.savedBanners.length <= maxSortOrder;
    }

    get hasPendingChanges(): boolean {
        return this.saving || this.orderChanged || (this.editorOpen && (this.form.dirty || !!this.selectedFile));
    }

    canLeave(): boolean {
        return !this.saving && (!this.hasPendingChanges || window.confirm('Есть несохранённые изменения. Выйти без сохранения?'));
    }

    get hasImage(): boolean {
        return !this.checkingImage && !this.imageError && !!(this.selectedFile || this.editing?.image);
    }

    get selectedStyle() {
        return this.typographyForm.controls[this.selectedPart];
    }

    get previewBanner(): BannerModel {
        return {
            ...this.form.getRawValue(),
            id: this.editing?.id ?? '',
            image: this.editing?.image ?? '',
            sortOrder: this.editing?.sortOrder ?? 0,
            createdAt: this.editing?.createdAt ?? null,
            updatedAt: this.editing?.updatedAt ?? null,
            typography: this.typography(),
        };
    }

    name(banner: BannerModel): string {
        return banner.title.trim().replace(/\s+/gu, ' ') || 'Баннер без заголовка';
    }

    load(): void {
        if (this.loading || !this.canLeave()) return;
        this.loading = true;
        this.error = '';
        this.feedback = '';
        this.orderError = false;
        this.api
            .getAll()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ data }) => {
                    this.banners = this.savedBanners = data;
                    this.loading = false;
                },
                error: () => {
                    this.error = 'Не удалось загрузить баннеры. Попробуйте ещё раз.';
                    this.loading = false;
                    this.orderError = this.orderChanged;
                },
            });
    }

    openEditor(banner: BannerModel | null = null): void {
        if (this.loading || this.saving || this.orderChanged || (!banner && this.needsOrderNormalization)) return;
        this.editing = banner;
        this.form.reset({
            title: banner?.title ?? '',
            subtitle: banner?.subtitle ?? '',
            buttonText: banner?.buttonText ?? '',
            buttonLink: banner?.buttonLink ?? '',
            isActive: banner?.isActive ?? false,
            typography: banner?.typography ?? {},
        });
        this.selectedPart = 'title';
        this.previewDevice = 'desktop';
        this.error = '';
        this.feedback = '';
        this.editorOpen = true;
        afterNextRender(() => this.editorHeading()?.nativeElement.focus(), { injector: this.injector });
    }

    cancelEditor(): void {
        if (!this.canLeave()) return;
        this.closeEditor();
    }

    async selectImage(input: HTMLInputElement): Promise<void> {
        const file = input.files?.[0];
        if (!file) return;
        this.clearImage();
        this.error = '';
        if (!imageTypes.includes(file.type) || file.size === 0) {
            this.imageError = 'Выберите изображение в формате JPEG, PNG, GIF или WebP.';
            return;
        }
        if (file.size >= maxImageBytes) {
            this.imageError = 'Изображение должно быть меньше 50 МБ.';
            return;
        }
        const preview = URL.createObjectURL(file);
        this.selectedFile = file;
        this.previewImage = preview;
        this.checkingImage = true;
        const image = new Image();
        image.src = preview;
        try {
            await image.decode();
            if (this.previewImage === preview) this.checkingImage = false;
        } catch {
            if (this.previewImage !== preview) return;
            this.clearImage();
            this.imageError = 'Не удалось прочитать изображение. Выберите другой файл.';
        }
    }

    clearImage(input?: HTMLInputElement): void {
        this.releasePreviewImage();
        this.selectedFile = null;
        this.checkingImage = false;
        this.imageError = '';
        if (input) input.value = '';
    }

    resetTypography(): void {
        this.typographyForm.reset();
        this.typographyForm.markAsDirty();
        this.error = '';
    }

    async saveBanner(): Promise<void> {
        if (!this.hasImage || this.saving) return;
        if (this.typographyForm.invalid) {
            this.error = 'Проверьте цвет и межстрочный интервал в настройках оформления.';
            return;
        }
        const { title, subtitle, buttonText, buttonLink, isActive } = this.form.getRawValue();
        if (Boolean(buttonText.trim()) !== Boolean(buttonLink.trim())) {
            this.error = 'Укажите текст и ссылку кнопки или оставьте оба поля пустыми.';
            return;
        }
        const changes: Omit<BannerInput, 'image' | 'sortOrder'> = { title, subtitle, buttonText, buttonLink: buttonLink.trim(), isActive };
        if (this.typographyForm.dirty) changes.typography = this.typography();
        this.saving = true;
        this.error = '';
        try {
            const { data } = this.editing
                ? await this.api.update(this.editing.id, this.selectedFile ? { ...changes, image: this.selectedFile } : changes)
                : await this.api.create({
                      ...changes,
                      image: this.selectedFile!,
                      sortOrder: Math.max(-1, ...this.savedBanners.map(banner => banner.sortOrder)) + 1,
                  });
            this.banners = this.savedBanners = this.editing
                ? this.savedBanners.map(banner => (banner.id === data.id ? data : banner))
                : [...this.savedBanners, data];
            this.closeEditor();
            this.feedback = data.isActive ? 'Баннер сохранён и показывается на главной.' : 'Баннер сохранён и скрыт с главной.';
        } catch (error) {
            this.error = this.apiError(error, 'Не удалось сохранить баннер. Попробуйте ещё раз.');
        } finally {
            this.saving = false;
        }
    }

    deleteBanner(): void {
        const banner = this.editing;
        if (!banner || banner.id === homeBannerId || this.saving || !window.confirm(`Удалить «${this.name(banner)}»?`)) return;
        this.saving = true;
        this.error = '';
        this.api
            .delete(banner.id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.banners = this.savedBanners = this.savedBanners.filter(item => item.id !== banner.id);
                    this.listPage.page = this.listPage.current(this.banners.length);
                    this.saving = false;
                    this.closeEditor();
                    this.feedback = 'Баннер удалён.';
                },
                error: error => {
                    this.error = this.apiError(error, 'Не удалось удалить баннер. Попробуйте ещё раз.');
                    this.saving = false;
                },
            });
    }

    move(index: number, offset: -1 | 1, focused: HTMLButtonElement, alternative: HTMLButtonElement): void {
        const target = index + offset;
        if (!this.banners || this.saving || this.loading || target < 0 || target >= this.banners.length) return;
        const ordered = [...this.banners];
        [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
        this.banners = ordered;
        this.listPage.page = Math.floor(target / this.listPage.size) + 1;
        this.error = '';
        this.orderError = false;
        this.feedback = `${this.name(ordered[target])}. Место ${target + 1} из ${ordered.length}.`;
        afterNextRender(
            () => {
                if (focused.isConnected) (focused.disabled ? alternative : focused).focus();
                else this.listHeading()?.nativeElement.focus();
            },
            { injector: this.injector },
        );
    }

    cancelOrder(): void {
        if (this.saving || this.loading) return;
        this.banners = this.savedBanners;
        this.error = '';
        this.orderError = false;
        this.feedback = 'Изменения порядка отменены.';
        afterNextRender(() => this.listHeading()?.nativeElement.focus(), { injector: this.injector });
    }

    saveOrder(): void {
        if (!this.banners || this.saving || this.loading || (!this.orderChanged && !this.needsOrderNormalization)) return;
        this.saving = true;
        this.error = '';
        this.orderError = false;
        this.feedback = '';
        this.api
            .saveOrder(this.banners.map(banner => banner.id))
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ data }) => {
                    this.banners = this.savedBanners = data;
                    this.saving = false;
                    this.feedback = 'Порядок сохранён.';
                    afterNextRender(() => this.listHeading()?.nativeElement.focus(), { injector: this.injector });
                },
                error: error => {
                    this.error = this.apiError(error, 'Не удалось сохранить порядок. Попробуйте ещё раз.');
                    this.orderError = true;
                    this.saving = false;
                },
            });
    }

    private closeEditor(): void {
        this.editorOpen = false;
        this.editing = null;
        this.error = '';
        this.clearImage();
        afterNextRender(() => this.listHeading()?.nativeElement.focus(), { injector: this.injector });
    }

    private releasePreviewImage(): void {
        if (!this.previewImage) return;
        URL.revokeObjectURL(this.previewImage);
        this.previewImage = null;
    }

    private textStyleForm() {
        return this.forms.group({
            color: ['', Validators.pattern(hexColor)],
            weight: this.forms.control<BannerTextStyle['weight'] | null>(null),
            italic: this.forms.control<boolean | null>(null),
            lineHeight: this.forms.control<number | null>(null, [Validators.min(1.1), Validators.max(1.8)]),
        });
    }

    private typography(): BannerTypography {
        const styles: BannerTypography = {};
        for (const { key } of this.textParts) {
            const controls = this.typographyForm.controls[key].controls;
            const { color, weight, italic, lineHeight } = this.typographyForm.controls[key].getRawValue();
            const style: BannerTextStyle = {};
            if (color && controls.color.valid) style.color = color;
            if (weight != null) style.weight = weight;
            if (italic != null) style.italic = italic;
            if (lineHeight != null && controls.lineHeight.valid) style.lineHeight = lineHeight;
            if (Object.keys(style).length) styles[key] = style;
        }
        return styles;
    }

    private apiError(error: unknown, fallback: string): string {
        return error instanceof HttpErrorResponse && error.status < 500 && typeof error.error === 'string' && error.error.trim()
            ? error.error
            : fallback;
    }
}
