import { AdminListPage, AdminPaginationComponent } from '../admin-pagination/admin-pagination.component';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Subscription, catchError, distinctUntilChanged, map, of, switchMap, timer } from 'rxjs';
import { AdminCollection, AdminCollectionInput, AdminCollectionService } from '../../services/admin-collection.service';
import { AdminPromotionService, PromotionProduct } from '../../services/admin-promotion.service';

const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const russianAlphabet = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя';
const latinSpellings = [
    'a',
    'b',
    'v',
    'g',
    'd',
    'e',
    'yo',
    'zh',
    'z',
    'i',
    'y',
    'k',
    'l',
    'm',
    'n',
    'o',
    'p',
    'r',
    's',
    't',
    'u',
    'f',
    'kh',
    'ts',
    'ch',
    'sh',
    'shch',
    '',
    'y',
    '',
    'e',
    'yu',
    'ya',
];

function suggestSlug(title: string): string {
    return title
        .toLowerCase()
        .replace(/[а-яё]/g, letter => latinSpellings[russianAlphabet.indexOf(letter)])
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-/, '')
        .slice(0, 80)
        .replace(/-$/, '');
}

@Component({
    selector: 'app-admin-collections',
    imports: [AdminPaginationComponent, ReactiveFormsModule],
    templateUrl: './admin-collections.component.html',
    styleUrl: './admin-collections.component.scss',
})
export class AdminCollectionsComponent implements OnInit {
    readonly listPage = new AdminListPage();

    private readonly api = inject(AdminCollectionService);
    private readonly productApi = inject(AdminPromotionService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly forms = inject(FormBuilder).nonNullable;
    readonly form = this.forms.group({ title: '', slug: '', description: '' });
    readonly search = this.forms.control('');
    readonly maxProducts = 50;

    collections: AdminCollection[] = [];
    editing: AdminCollection | null = null;
    productIds: string[] = [];
    matches: PromotionProduct[] | null = [];
    editorOpen = false;
    loading = false;
    saving = false;
    searchError = false;
    selectedProductsError = false;
    loadingProducts = false;
    error = '';
    feedback = '';
    private readonly productNames = new Map<string, string>();
    private hydration?: Subscription;

    ngOnInit(): void {
        this.form.controls.title.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(title => {
            if (!this.editing && this.form.controls.slug.pristine) this.form.controls.slug.setValue(suggestSlug(title));
        });
        this.search.valueChanges
            .pipe(
                map(value => value.trim()),
                distinctUntilChanged(),
                switchMap(query => {
                    this.searchError = false;
                    if (!query) return of([]);
                    this.matches = null;
                    return timer(300).pipe(
                        switchMap(() => this.productApi.products({ q: query })),
                        catchError(() => {
                            this.searchError = true;
                            return of([]);
                        }),
                    );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(matches => (this.matches = matches));
        this.load();
    }

    get hasPendingChanges(): boolean {
        return this.saving || (this.editorOpen && this.form.dirty);
    }

    canLeave(): boolean {
        return !this.saving && (!this.hasPendingChanges || window.confirm('Есть несохранённые изменения. Выйти без сохранения?'));
    }

    load(): void {
        this.loading = true;
        this.error = '';
        this.api
            .list()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: collections => {
                    this.collections = collections;
                    this.loading = false;
                },
                error: () => {
                    this.error = 'Не удалось загрузить подборки.';
                    this.loading = false;
                },
            });
    }

    open(collection: AdminCollection | null = null): void {
        this.editing = collection;
        this.editorOpen = true;
        this.error = '';
        this.feedback = '';
        this.form.reset({ title: collection?.title ?? '', slug: collection?.slug ?? '', description: collection?.description ?? '' });
        this.productIds = [...(collection?.productIds ?? [])];
        this.productNames.clear();
        this.loadSelectedProducts();
    }

    close(): void {
        if (this.canLeave()) this.closeEditor();
    }

    private closeEditor(): void {
        this.hydration?.unsubscribe();
        this.search.reset();
        this.editorOpen = false;
        this.error = '';
    }

    loadSelectedProducts(): void {
        this.hydration?.unsubscribe();
        this.selectedProductsError = false;
        this.loadingProducts = this.productIds.length > 0;
        if (!this.loadingProducts) return;

        this.hydration = this.productApi
            .products({ ids: this.productIds.join(',') })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: products => {
                    for (const product of products) this.productNames.set(product.id, this.productTitle(product));
                    this.loadingProducts = false;
                },
                error: () => {
                    this.loadingProducts = false;
                    this.selectedProductsError = true;
                },
            });
    }

    productTitle(product: PromotionProduct): string {
        return product.fullTitle || product.title;
    }

    selectedProductTitle(id: string): string {
        return this.productNames.get(id) ?? `Товар ${id}`;
    }

    addProduct(product: PromotionProduct): void {
        if (this.productIds.length >= this.maxProducts || this.productIds.includes(product.id)) return;
        this.productIds.push(product.id);
        this.productNames.set(product.id, this.productTitle(product));
        this.form.markAsDirty();
    }

    removeProduct(index: number): void {
        this.productIds.splice(index, 1);
        this.form.markAsDirty();
    }

    moveProduct(index: number, direction: -1 | 1): void {
        const next = index + direction;
        if (next < 0 || next >= this.productIds.length) return;
        [this.productIds[index], this.productIds[next]] = [this.productIds[next], this.productIds[index]];
        this.form.markAsDirty();
    }

    save(isPublished: boolean): void {
        if (this.saving) return;
        const values = this.form.getRawValue();
        const input: AdminCollectionInput = {
            title: values.title.trim(),
            slug: this.editing?.slug ?? values.slug.trim(),
            description: values.description.trim(),
            isPublished,
            productIds: [...this.productIds],
        };
        this.error = '';
        if (!input.title || [...input.title].length > 160) {
            this.error = 'Укажите название длиной до 160 символов.';
        } else if (input.slug.length > 80 || !slugPattern.test(input.slug)) {
            this.error = 'Укажите адрес до 80 символов. Используйте строчные латинские буквы и цифры, разделённые дефисами.';
        } else if ([...input.description].length > 600) {
            this.error = 'Сократите описание до 600 символов.';
        } else if (isPublished && !input.productIds.length) {
            this.error = 'Добавьте хотя бы один товар, чтобы опубликовать подборку.';
        }
        if (this.error) return;

        this.saving = true;
        this.api
            .save(input, this.editing?.id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: collection => {
                    this.collections = this.editing
                        ? this.collections.map(item => (item.id === collection.id ? collection : item))
                        : [collection, ...this.collections];
                    this.saving = false;
                    this.closeEditor();
                    this.feedback = 'Подборка сохранена.';
                },
                error: (error: HttpErrorResponse) => {
                    this.saving = false;
                    const message =
                        (error.status === 400 || error.status === 409) && typeof error.error === 'string' ? error.error.trim() : '';
                    this.error = message || 'Не удалось сохранить подборку. Попробуйте ещё раз.';
                },
            });
    }

    collectionPath(collection: AdminCollection): string {
        return '/collections/' + encodeURIComponent(collection.slug);
    }

    async copyLink(collection: AdminCollection): Promise<void> {
        try {
            await navigator.clipboard.writeText(new URL(this.collectionPath(collection), window.location.origin).href);
            this.feedback = 'Ссылка скопирована.';
        } catch {
            this.feedback = 'Не удалось скопировать ссылку. Скопируйте её вручную.';
        }
    }
}
