import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ListResponse, SingleResponse } from '../base/schemas/base_schema';

export interface AdminCollectionInput {
    slug: string;
    title: string;
    description: string;
    isPublished: boolean;
    productIds: string[];
}

export interface AdminCollection extends AdminCollectionInput {
    id: string;
}

@Injectable({ providedIn: 'root' })
export class AdminCollectionService {
    private readonly http = inject(HttpClient);
    private readonly url = environment.server_url + '/admin/collections';

    list() {
        return this.http.get<ListResponse<AdminCollection>>(this.url).pipe(map(response => response.data));
    }

    save(input: AdminCollectionInput, id?: string) {
        const request = id
            ? this.http.put<SingleResponse<AdminCollection>>(this.url + '/' + encodeURIComponent(id), input)
            : this.http.post<SingleResponse<AdminCollection>>(this.url, input);
        return request.pipe(map(response => response.data));
    }
}
