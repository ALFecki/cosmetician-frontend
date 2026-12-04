import { CartItemInput, CartQuote, CheckoutRequest, QuoteRequest } from '../models/checkout.model';
import { PersonModel } from '../models/person.model';
import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, firstValueFrom, from, map, Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ListResponse, SingleResponse } from '../base/schemas/base_schema';
import { DataService } from '../base/services/data.service';
import { AdminOrderPage, AdminOrderSort, OrderMinimalModel, OrderModel } from '../models/order.model';
import { CreateOrderSchema, FilterOrderSchema, UpdateOrderSchema } from '../schemas/order.schema';
import { ToastService } from './toast.service';
import { SKIP_GLOBAL_LOADER } from '../interceptors/loader.interceptor';

@Injectable({
    providedIn: 'root',
})
export class OrderService extends DataService<OrderModel, CreateOrderSchema, UpdateOrderSchema, FilterOrderSchema> {
    protected override endpoint = 'order';
    currentOrder: OrderModel | null = null;
    toastService: ToastService = inject(ToastService);

    constructor(private httpClient: HttpClient) {
        super(httpClient);
    }

    getCourierLocalities(): Observable<string[]> {
        return this.http.get<string[]>(`${environment.server_url}/checkout/courier-localities`, {
            context: new HttpContext().set(SKIP_GLOBAL_LOADER, true),
            timeout: 5000,
        });
    }

    quoteCart(request: QuoteRequest): Promise<CartQuote> {
        return firstValueFrom(this.http.post<CartQuote>(`${environment.server_url}/checkout/cart/quote`, request));
    }
    getCheckoutCart(): Promise<CartQuote> {
        return firstValueFrom(this.http.get<CartQuote>(`${environment.server_url}/checkout/cart`));
    }
    mergeCheckoutCart(mergeId: string, items: CartItemInput[]): Promise<CartQuote> {
        return firstValueFrom(this.http.post<CartQuote>(`${environment.server_url}/checkout/cart/merge`, { mergeId, items }));
    }
    replaceCheckoutCart(cartId: string, expectedRevision: number, items: CartItemInput[], promoCode: string | null): Promise<CartQuote> {
        return firstValueFrom(
            this.http.put<CartQuote>(`${environment.server_url}/checkout/cart`, { cartId, expectedRevision, items, promoCode }),
        );
    }
    addCheckoutCartItem(cartId: string, variantId: string, operationId: string): Promise<CartQuote> {
        return firstValueFrom(
            this.http.post<CartQuote>(
                `${environment.server_url}/checkout/cart/items`,
                { cartId, variantId, operationId },
                { timeout: 10_000 },
            ),
        );
    }
    confirmCheckout(request: CheckoutRequest): Promise<OrderModel> {
        return firstValueFrom(this.http.post<OrderModel>(`${environment.server_url}/checkout`, request));
    }
    findCheckoutAttempt(key: string): Promise<OrderModel | null> {
        return firstValueFrom(
            this.http.get<OrderModel>(`${environment.server_url}/checkout/attempt/${key}`).pipe(
                catchError(error => {
                    if (error.status === 404) return of(null);
                    throw error;
                }),
            ),
        );
    }
    updateContactProfile(firstName: string, secondName: string, email: string | null): Promise<PersonModel> {
        return firstValueFrom(this.http.patch<PersonModel>(`${environment.server_url}/checkout/profile`, { firstName, secondName, email }));
    }

    getProductCount(): Observable<number> {
        if (this.currentOrder) {
            return of(this.currentOrder.products.length);
        }
        return of(0);
    }

    getAdminPage(params: {
        page: number;
        limit: number;
        status: string;
        q: string;
        sort: AdminOrderSort;
        from?: string;
        to?: string;
    }): Observable<AdminOrderPage> {
        return this.http.post<AdminOrderPage>(`${environment.server_url}/admin/orders/search`, params, {
            context: new HttpContext().set(SKIP_GLOBAL_LOADER, true),
            timeout: 15_000,
        });
    }

    getAllMinimal(filter: FilterOrderSchema | null = null): Observable<OrderMinimalModel[]> {
        const params = this.buildFilters(filter);
        return this.http.get<ListResponse<OrderMinimalModel>>(`${environment.server_url}/${this.endpoint}_minimal`, { params }).pipe(
            map(response => {
                if (response.status) {
                    return response.data;
                } else {
                    this.toastService.show('Ошибка получения заказов', 'error');
                    return [];
                }
            }),
        );
    }

    getMinimalById(id: string): Observable<OrderMinimalModel | null> {
        return this.http.get<SingleResponse<OrderMinimalModel>>(`${environment.server_url}/${this.endpoint}_minimal/${id}`).pipe(
            map(response => {
                if (response.status) {
                    return response.data;
                } else {
                    this.toastService.show('Ошибка получения заказа', 'error');
                    return null;
                }
            }),
        );
    }

    async addProductToOrder(variantId: string): Promise<OrderModel | null> {
        const order = await firstValueFrom(
            this.http.post<OrderModel>(`${environment.server_url}/${this.endpoint}/attach_product/${variantId}`, {}),
        );

        if (order) {
            this.currentOrder = order;
            this.toastService.show('Товар добавлен в заказ', 'success');
            return this.currentOrder;
        } else {
            return null;
        }
    }

    getLastNotCheckedOrder(): Observable<OrderModel | null> {
        return this.http
            .get<{
                status: boolean;
                data: OrderModel;
            }>(`${environment.server_url}/${this.endpoint}/person/last_non_checked`, { withCredentials: true })
            .pipe(
                map(order => {
                    if (order.status && order.data) {
                        this.currentOrder = order.data;
                        return this.currentOrder;
                    } else {
                        return null;
                    }
                }),
                catchError(() => {
                    this.toastService.show('Ошибка получения последнего заказа', 'error');
                    return of(null);
                }),
            );
    }

    async changeQuantity(variantId: string, quantity: number): Promise<OrderModel | null> {
        if (this.currentOrder) {
            const cartItem = this.currentOrder.products.find(item => item.variant.id === variantId);
            const newOrder = await firstValueFrom(
                this.http.patch<OrderModel>(
                    `${environment.server_url}/${this.endpoint}/product/${variantId}/quantity/${quantity}`,
                    cartItem,
                ),
            );
            this.currentOrder = newOrder;
            this.toastService.show('Количество товара изменено', 'success');
            return this.currentOrder;
        }
        return null;
    }

    async changeBatchQuantities(cartItems: Record<string, number>): Promise<OrderModel | null> {
        const result = await firstValueFrom(
            this.http.put<{ status: boolean; data: OrderModel }>(
                `${environment.server_url}/${this.endpoint}/batch-quantity`,
                { variants: cartItems },
                { withCredentials: true },
            ),
        )
            .then(order => {
                if (order.status) {
                    this.currentOrder = order.data;
                    return this.currentOrder;
                } else {
                    return null;
                }
            })
            .catch(() => {
                return null;
            });
        return result;
    }

    async removeProduct(productId: string): Promise<OrderModel | null> {
        if (this.currentOrder) {
            const newOrder = await firstValueFrom(
                this.http.delete<OrderModel>(`${environment.server_url}/${this.endpoint}/product/${productId}`),
            );
            this.currentOrder = newOrder;
            this.toastService.show('Товар удален из заказа', 'success');
            return this.currentOrder;
        }
        return null;
    }

    async syncOrder(): Promise<OrderModel | null> {
        await firstValueFrom(
            this.http.get(`${environment.server_url}/${this.endpoint}/products/sync`, {
                withCredentials: true,
            }),
        );
        this.currentOrder = null;
        return this.currentOrder;
    }

    async checkout(withPayment = false): Promise<OrderModel | null> {
        try {
            const order = await firstValueFrom(
                this.http.get<OrderModel>(`${environment.server_url}/${this.endpoint}/person/checkout?withPayment=${withPayment}`, {
                    withCredentials: true,
                }),
            );

            if (order) {
                this.currentOrder = null; // Clear current order after checkout
                this.toastService.show('Заказ успешно оформлен', 'success');
                return order;
            }
            return null;
        } catch (error) {
            this.toastService.show('Ошибка при оформлении заказа', 'error');
            throw error;
        }
    }

    getUserMinimalOrders(personId: string): Observable<OrderMinimalModel[]> {
        return this.getAllMinimal({ personId });
    }

    getUserOrders(): Observable<OrderModel[]> {
        return this.getAll({ personId: this.currentOrder!.personId }).pipe(
            map(response => {
                if (response.status) {
                    return response.data;
                } else {
                    this.toastService.show('Ошибка получения заказов', 'error');
                    return [];
                }
            }),
        );
    }

    updateStatus(to: string, orderId: string, status: string): Observable<OrderModel | null> {
        let statusString;
        switch (status) {
            case 'Checked':
                statusString = 'Подтвержден';
                break;
            case 'Processing':
                statusString = 'В обработке';
                break;
            case 'InDelivery':
                statusString = 'В доставке';
                break;
            case 'Delivered':
                statusString = 'Доставлен';
                break;
            case 'Completed':
                statusString = 'Завершен';
                break;
            case 'Cancelled':
                statusString = 'Отменен';
                break;
            default:
                this.toastService.show('Недопустимый статус заказа', 'error');
                return of(null);
        }
        this.http
            .get(`${environment.server_url}/email/send_status_update`, {
                params: {
                    to,
                    orderId,
                    status: statusString,
                },
                withCredentials: true,
            })
            .pipe(
                catchError(error => {
                    console.error('Error sending status update email:', error);
                    return of(null);
                }),
            )
            .subscribe();
        return from(this.update(orderId, { status })).pipe(
            map(response => {
                if ((response as SingleResponse<OrderModel>).status) {
                    this.toastService.show('Статус заказа успешно обновлен', 'success');
                    return (response as SingleResponse<OrderModel>).data;
                } else {
                    this.toastService.show('Ошибка при обновлении статуса заказа', 'error');
                    return null;
                }
            }),
        );
    }

    applyPromocode(promoCode: string): Observable<OrderModel | null> {
        return this.http
            .post<SingleResponse<OrderModel>>(`${environment.server_url}/${this.endpoint}/apply-promo-code`, { promoCode })
            .pipe(
                map(response => {
                    if (response.status) {
                        this.toastService.show('Промокод успешно применён', 'success');
                        return response.data;
                    } else {
                        this.toastService.show('Ошибка при применении промокода', 'error');
                        return null;
                    }
                }),
            );
    }
}
