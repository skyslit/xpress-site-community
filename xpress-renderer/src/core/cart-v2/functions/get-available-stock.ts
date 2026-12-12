import { ObjectId } from "mongodb";
import { getDb } from "../../../db";

export function isStaleOptionLine(product: any, extras: any): boolean {
    if (product.hasProductOptions !== true) {
        return false;
    }

    const slug = extras?.optionSlug;
    if (!slug) {
        return true;
    }

    return !product.productOptions.some((option: any) => option.slug === slug);
}

export async function getAvailableStock(productId: string, productOptionSlug?: string) {
    const db = getDb();
    const productsCollection = db.collection('products');
    const product = await productsCollection.findOne({ _id: ObjectId.createFromHexString(productId) });
    if (!product) {
        throw new Error('Product not found');
    }

    if (product.isDigital === true) {
        return product.inStock === true ? Number.POSITIVE_INFINITY : 0;
    }

    if (product.productOptions.length > 1 && product.hasProductOptions) {
        if (!productOptionSlug) {
            return 0;
        }

        const productOption = product.productOptions.find((option: any) => option.slug === productOptionSlug);
        if (!productOption) {
            return 0;
        }
        return productOption.stock;
    } else if (product.hasProductOptions === false || product.productOptions.length === 1) {
        return product.productOptions[0].stock;
    } else {
        throw new Error('Product cannot be purchased');
    }
}
