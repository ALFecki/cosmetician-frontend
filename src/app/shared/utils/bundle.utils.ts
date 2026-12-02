import { ProductModel, ProductVariantModel } from '../models/product.model';
import { getVariantPriceInfo } from './promotion.utils';

export interface BundleComparison {
    separateCents: number;
    bundleCents: number;
    savingsCents: number;
}

export function getBundleComparison(
    product: ProductModel | null,
    variant: ProductVariantModel | null | undefined,
    isPriceRevealed: boolean,
): BundleComparison | undefined {
    const separateCents = product?.bundleSeparatePriceCents;
    if (!product?.bundleItems?.length || !separateCents || !variant || variant.isDeleted || (product.isPriceHidden && !isPriceRevealed)) {
        return undefined;
    }

    const price = getVariantPriceInfo(variant, product.promotions);
    const bundleCents = Math.round((price.discountedPrice ?? price.originalPrice) * 100);
    const savingsCents = separateCents - bundleCents;
    return savingsCents > 0 ? { separateCents, bundleCents, savingsCents } : undefined;
}
