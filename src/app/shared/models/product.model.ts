import { BrandModel } from './brand.model';
import { CategoryModel } from './category.model';
import { CountryModel } from './country.model';
import { PromocodeModel } from './promocode.model';
import { PromotionModel } from './promotion.model';

export interface BundleItem {
    variantId?: string;
    productId?: string;
    name: string;
    volume?: number;
    quantity: number;
    isGift: boolean;
}

export interface ProductModel {
    id: string;
    title: string;
    fullTitle: string;
    description: string;
    image: string;
    methodOfUse?: string;
    composition?: string;
    brandId: string;
    brand: BrandModel;

    productScopeIds: string[];
    productScopes: ProductScopeModel[];
    productTypeId: string;
    productType: ProductTypeModel;
    countries: CountryModel[];
    categories: CategoryModel[];

    promotions: PromotionModel[];
    promoCodes: PromocodeModel[];

    variants: ProductVariantModel[];

    isPriceHidden?: boolean;
    isManagedBundle?: boolean;
    bundleItems?: BundleItem[];
    bundleSeparatePriceCents?: number;
    bundles?: { id: string; title: string }[];

    isDeleted: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface ProductVariantModel {
    id: string;
    productId: string;
    volume: number;
    costPrice: number;
    price: number;
    promotionPrice?: {
        finalCents: number;
        savingCents: number;
        promotionId: string | null;
    };
    isDefault: boolean;
    isDeleted: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface ProductTypeModel {
    id: string;
    title: string;
    description: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface ProductScopeModel {
    id: string;
    title: string;
    description: string;
    createdAt: Date;
    updatedAt: Date;
}
