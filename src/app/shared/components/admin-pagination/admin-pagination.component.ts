import { Component, computed, input, output } from '@angular/core';
import { IconsModule } from '../../base/icons/icons.module';

export const adminPageSize = 20;

export class AdminListPage {
    page = 1;

    constructor(readonly size = adminPageSize) {}

    current(total: number): number {
        return Math.min(this.page, Math.max(1, Math.ceil(total / this.size)));
    }

    items<T>(items: readonly T[]): T[] {
        const page = this.current(items.length);
        return items.slice((page - 1) * this.size, page * this.size);
    }
}

@Component({
    selector: 'app-admin-pagination',
    imports: [IconsModule],
    template: `
        @if (pages() > 1) {
            <nav aria-label="Страницы списка">
                <span aria-live="polite">{{ first() }}–{{ last() }} из {{ total() }}</span>
                <div>
                    <button type="button" aria-label="Предыдущая страница" [disabled]="page() <= 1" (click)="pageChange.emit(page() - 1)">
                        <i-bs name="chevron-left"></i-bs>
                    </button>
                    <span>Страница {{ page() }} из {{ pages() }}</span>
                    <button
                        type="button"
                        aria-label="Следующая страница"
                        [disabled]="page() >= pages()"
                        (click)="pageChange.emit(page() + 1)"
                    >
                        <i-bs name="chevron-right"></i-bs>
                    </button>
                </div>
            </nav>
        }
    `,
    styles: `
        :host {
            display: block;
        }

        nav,
        nav div {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }

        nav {
            justify-content: space-between;
            padding: 10px 14px;
            border-top: 1px solid var(--admin-line, #e7e7e5);
            color: var(--admin-muted, #66686e);
            font-size: 12px;
        }

        button {
            display: grid;
            place-items: center;
            min-width: 36px;
            min-height: 36px;
            border: 1px solid var(--admin-line, #e7e7e5);
            border-radius: 6px;
            background: white;
            color: var(--admin-ink, #25282c);
        }

        button:hover:not(:disabled) {
            border-color: var(--admin-accent, #ae3d5b);
            color: var(--admin-accent, #ae3d5b);
        }

        button:focus-visible {
            outline: 2px solid var(--admin-accent, #ae3d5b);
            outline-offset: 2px;
        }

        button:disabled {
            opacity: 0.45;
        }
    `,
})
export class AdminPaginationComponent {
    total = input.required<number>();
    page = input.required<number>();
    pageSize = input(adminPageSize);
    pageChange = output<number>();
    pages = computed(() => Math.ceil(this.total() / this.pageSize()));
    first = computed(() => (this.page() - 1) * this.pageSize() + 1);
    last = computed(() => Math.min(this.page() * this.pageSize(), this.total()));
}
