import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ListResponse, SingleResponse } from '../base/schemas/base_schema';
import { BundleItem } from '../models/product.model';
import { uploadImage } from '../utils/upload-image';

export interface AdminBundle {
    productId: string;
    title: string;
    priceCents?: number;
    isActive?: boolean;
    isPriceHidden?: boolean;
    image?: string;
    items: BundleItem[];
}

type BundleItemInput = Pick<BundleItem, 'variantId' | 'quantity' | 'isGift'> & { name?: string };

type AdminBundleInput = { items: BundleItemInput[] } & Pick<AdminBundle, 'image' | 'isPriceHidden'> &
    ((Pick<AdminBundle, 'title'> & Required<Pick<AdminBundle, 'priceCents' | 'isActive'>>) | { title?: never });

@Injectable({ providedIn: 'root' })
export class AdminBundleService {
    private readonly http = inject(HttpClient);
    private readonly url = environment.server_url + '/admin/bundles';

    list() {
        return this.http.get<ListResponse<AdminBundle>>(this.url, { transferCache: false }).pipe(map(response => response.data));
    }

    get(productId: string) {
        return this.http
            .get<SingleResponse<AdminBundle>>(this.url + '/' + encodeURIComponent(productId), { transferCache: false })
            .pipe(map(response => response.data));
    }

    delete(productId: string) {
        return this.http.delete<void>(this.url + '/' + encodeURIComponent(productId));
    }

    uploadImage(file: File) {
        return uploadImage(this.http, environment.server_url, file);
    }

    save(productId: string, input: AdminBundleInput) {
        return this.http
            .put<SingleResponse<AdminBundle>>(this.url + '/' + encodeURIComponent(productId), input)
            .pipe(map(response => response.data));
    }
}
