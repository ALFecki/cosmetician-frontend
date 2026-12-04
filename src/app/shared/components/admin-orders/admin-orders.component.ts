import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, TemplateRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NgbDropdownModule, NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, Subject, switchMap } from 'rxjs';
import { IconsModule } from '../../base/icons/icons.module';
import { AdminOrderListItem, AdminOrderSort, OrderMinimalModel } from '../../models/order.model';
import { OrderService } from '../../services/order.service';
import { ToastService } from '../../services/toast.service';
import { AnalyticsPeriod, formatAnalyticsDate, parseAnalyticsPeriod } from '../../utils/analytics-period';
import { AdminOrderDetailsComponent } from '../admin-order-details/admin-order-details.component';
import { adminOrderStatuses, adminOrderStatusLabel, adminOrderPaymentLabel } from '../admin-order-details/admin-order-status';
import { AdminPaginationComponent, adminPageSize } from '../admin-pagination/admin-pagination.component';

@Component({
    selector: 'app-admin-orders',
    templateUrl: './admin-orders.component.html',
    styleUrl: './admin-orders.component.scss',
    imports: [
        CommonModule,
        FormsModule,
        ReactiveFormsModule,
        IconsModule,
        AdminOrderDetailsComponent,
        AdminPaginationComponent,
        NgbDropdownModule,
        RouterLink,
    ],
})
export class AdminOrdersComponent implements OnInit {
    private readonly destroyRef = inject(DestroyRef);
    private readonly orderService = inject(OrderService);
    private readonly toastService = inject(ToastService);
    private readonly modalService = inject(NgbModal);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly reload = new Subject<void>();

    readonly search = new FormControl('', { nonNullable: true });
    readonly pageSize = adminPageSize;
    readonly statusOptions = adminOrderStatuses;
    readonly statusLabel = adminOrderStatusLabel;
    readonly paymentStatusLabel = adminOrderPaymentLabel;
    readonly formatDate = formatAnalyticsDate;

    orders: AdminOrderListItem[] = [];
    total = 0;
    page = 1;
    status = '';
    period: AnalyticsPeriod | null = null;
    sort: AdminOrderSort = 'newest';
    loading = true;
    error = false;
    updating = false;
    selectedOrderId: string | null = null;

    constructor() {
        this.reload
            .pipe(
                switchMap(() => {
                    this.loading = true;
                    this.error = false;
                    return this.orderService
                        .getAdminPage({
                            page: this.page,
                            limit: this.pageSize,
                            status: this.status,
                            q: this.search.value.trim(),
                            sort: this.sort,
                            ...this.period,
                        })
                        .pipe(catchError(() => of(null)));
                }),
                takeUntilDestroyed(),
            )
            .subscribe(result => {
                if (result) {
                    const last = Math.max(1, Math.ceil(result.total / this.pageSize));
                    if (this.page > last) {
                        this.goToPage(last);
                        return;
                    }
                    this.orders = result.data;
                    this.total = result.total;
                }
                this.error = result === null;
                this.loading = false;
            });

        this.search.valueChanges.pipe(debounceTime(250), takeUntilDestroyed()).subscribe(() => this.goToPage(1));
    }

    ngOnInit(): void {
        this.route.queryParamMap
            .pipe(
                filter(query => query.get('section') === 'orders' || !this.route.routeConfig),
                map(query => ({
                    status: this.statusOptions.find(option => option.value === query.get('status'))?.value ?? '',
                    period: parseAnalyticsPeriod(query.get('from'), query.get('to')),
                })),
                distinctUntilChanged(
                    (first, second) =>
                        first.status === second.status &&
                        first.period?.from === second.period?.from &&
                        first.period?.to === second.period?.to,
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ status, period }) => {
                this.status = status;
                this.period = period;
                this.goToPage(1);
            });
    }

    loadOrders(): void {
        this.reload.next();
    }

    goToPage(page: number): void {
        this.page = page;
        this.loadOrders();
    }

    setStatus(status: string): void {
        this.setFilters(status, this.period);
    }

    removePeriod(): void {
        this.setFilters(this.status, null);
    }

    private setFilters(status: string, period: AnalyticsPeriod | null): void {
        if (this.route.routeConfig && (status !== this.status || period !== this.period)) {
            void this.router.navigate([], {
                relativeTo: this.route,
                queryParams: { section: 'orders', status: status || null, ...period },
            });
            return;
        }
        this.status = status;
        this.period = period;
        this.goToPage(1);
    }

    setSort(sort: AdminOrderSort): void {
        this.sort = sort;
        this.goToPage(1);
    }

    clearFilters(): void {
        this.search.setValue('', { emitEvent: false });
        this.setFilters('', null);
    }

    openDetails(id: string, content: TemplateRef<unknown>): void {
        this.selectedOrderId = id;
        this.modalService.open(content, {
            size: 'xl',
            centered: true,
            scrollable: true,
            windowClass: 'skviderm-admin-modal',
            ariaLabelledBy: 'admin-order-title',
        });
    }

    readonly onOrderDetailsSaved = (updated: OrderMinimalModel): void => {
        this.orders = this.orders.map(order => (order.id === updated.id ? { ...order, status: updated.status } : order));
        this.loadOrders();
    };

    async copyOrderLink(order: AdminOrderListItem): Promise<void> {
        try {
            await navigator.clipboard.writeText(new URL('/admin/order/' + order.id, window.location.origin).href);
            this.toastService.show('Ссылка на заказ скопирована', 'success');
        } catch {
            this.toastService.show('Не удалось скопировать ссылку', 'error');
        }
    }

    updateOrderStatus(order: AdminOrderListItem, status: string): void {
        if (this.updating) return;
        this.updating = true;
        this.orderService
            .updateStatus(order.personId, order.id, status)
            .pipe(
                catchError(() => of(null)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(updated => {
                this.updating = false;
                if (updated) this.onOrderDetailsSaved(updated);
                else this.toastService.show('Не удалось изменить статус заказа', 'error');
            });
    }
}
