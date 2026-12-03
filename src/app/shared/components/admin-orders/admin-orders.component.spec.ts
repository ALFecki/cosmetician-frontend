import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { AdminOrderListItem, AdminOrderPage } from '../../models/order.model';
import { OrderService } from '../../services/order.service';
import { ToastService } from '../../services/toast.service';
import { AdminOrdersComponent } from './admin-orders.component';

describe('Admin orders list', () => {
    let orders: jasmine.SpyObj<OrderService>;
    let fixture: ComponentFixture<AdminOrdersComponent>;
    const entry: AdminOrderListItem = {
        id: 'order',
        personId: 'customer',
        orderId: '7568',
        status: 'Checked',
        paymentStatus: 'Pending',
        totalPrice: 176.35,
        createdAt: new Date('2026-11-19T06:30:00Z'),
        firstName: 'Мария',
        secondName: 'Примерова',
        phone: '+375290000001',
        email: null,
    };

    beforeEach(() => {
        orders = jasmine.createSpyObj<OrderService>('OrderService', ['getAdminPage']);
        orders.getAdminPage.and.returnValue(of({ data: [entry], total: 45 }));
        TestBed.configureTestingModule({
            imports: [AdminOrdersComponent],
            providers: [
                provideRouter([]),
                { provide: OrderService, useValue: orders },
                { provide: ToastService, useValue: { show: jasmine.createSpy() } },
            ],
        });
        fixture = TestBed.createComponent(AdminOrdersComponent);
        fixture.detectChanges();
    });

    it('sends paging, search and status to the API and starts on page one after filtering', fakeAsync(() => {
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('tbody')?.textContent).toContain('Мария Примерова');
        root.querySelector<HTMLButtonElement>('[aria-label="Следующая страница"]')!.click();
        fixture.detectChanges();
        expect(orders.getAdminPage.calls.mostRecent().args[0]).toEqual({ page: 2, limit: 20, status: '', q: '', sort: 'newest' });
        expect(root.querySelector('app-admin-pagination')?.textContent).toContain('21–40 из 45');

        const search = root.querySelector<HTMLInputElement>('input[type=search]')!;
        search.value = '  Примерова  ';
        search.dispatchEvent(new Event('input'));
        tick(250);
        fixture.detectChanges();
        expect(orders.getAdminPage.calls.mostRecent().args[0]).toEqual({
            page: 1,
            limit: 20,
            status: '',
            q: 'Примерова',
            sort: 'newest',
        });

        const status = root.querySelector<HTMLSelectElement>('select')!;
        status.value = 'Processing';
        status.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(orders.getAdminPage.calls.mostRecent().args[0].status).toBe('Processing');
    }));

    it('ignores stale requests and returns to the last available page when results shrink', () => {
        const slow = new Subject<AdminOrderPage>();
        orders.getAdminPage.and.callFake(({ page, status }) => {
            if (page === 2) return slow;
            if (page === 3) return of({ data: [], total: 1 });
            return of({ data: [{ ...entry, orderId: status === 'Checked' ? '1234' : '7568' }], total: 1 });
        });
        fixture.componentInstance.goToPage(2);
        fixture.componentInstance.setStatus('Checked');
        slow.next({ data: [{ ...entry, orderId: 'stale' }], total: 45 });
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('#1234');
        expect(fixture.nativeElement.textContent).not.toContain('stale');

        fixture.componentInstance.goToPage(3);
        fixture.detectChanges();
        expect(orders.getAdminPage.calls.mostRecent().args[0].page).toBe(1);
        expect(fixture.nativeElement.querySelector('app-admin-pagination nav')).toBeNull();
    });
});
