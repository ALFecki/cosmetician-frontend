import { ParamMap, Params } from '@angular/router';
import { FilterProductSchema } from '../../schemas/product.schema';

export const catalogChoiceGroups = [
    { field: 'categoryId', param: 'category', label: 'Задачи ухода' },
    { field: 'brandId', param: 'brand', label: 'Бренды' },
    { field: 'productScopeId', param: 'scope', label: 'Зоны применения' },
] as const;

export const catalogRanges = [
    { min: 'minPrice', max: 'maxPrice', label: 'Цена', unit: 'BYN', step: 0.01 },
    { min: 'minVolume', max: 'maxVolume', label: 'Объём', unit: 'мл', step: 'any' },
] as const;

export type CatalogChoiceField = (typeof catalogChoiceGroups)[number]['field'];
export type CatalogChoices = Partial<Record<CatalogChoiceField, { id: string; title: string }[]>>;

export const catalogSorts = { title: 'title', 'price-asc': 'price', 'price-desc': '-price', createdAt: '-created_at' } as const;
export type CatalogSort = keyof typeof catalogSorts;

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function catalogFiltersFromUrl(params: ParamMap): FilterProductSchema {
    const filters: FilterProductSchema = {
        title: params.get('q')?.trim() || undefined,
        hasPromotion: params.get('promo') === 'true' || undefined,
    };
    for (const { field, param } of catalogChoiceGroups) {
        const ids = [
            ...new Set(
                params
                    .getAll(param)
                    .filter(id => uuid.test(id))
                    .map(id => id.toLowerCase()),
            ),
        ];
        if (ids.length) filters[field] = ids;
    }
    for (const { min, max, step } of catalogRanges) {
        const lower = readCatalogBound(params.get(min), step);
        const upper = readCatalogBound(params.get(max), step);
        if (lower !== undefined && upper !== undefined && lower > upper) continue;
        filters[min] = lower;
        filters[max] = upper;
    }
    return filters;
}

export function readCatalogBound(raw: string | null, step: (typeof catalogRanges)[number]['step']): number | undefined {
    const pattern = step === 'any' ? /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i : /^\d+(?:\.\d{1,2})?$/;
    if (!raw || !pattern.test(raw)) return undefined;
    const value = Number(raw);
    return value <= Number.MAX_SAFE_INTEGER ? value : undefined;
}

export function catalogFilterQuery(filters: FilterProductSchema): Params {
    const params: Params = {
        q: filters.title?.trim() || null,
        promo: filters.hasPromotion ? 'true' : null,
    };
    for (const { field, param } of catalogChoiceGroups) {
        params[param] = filters[field]?.length ? filters[field] : null;
    }
    for (const { min, max } of catalogRanges) {
        params[min] = filters[min] ?? null;
        params[max] = filters[max] ?? null;
    }
    return params;
}
