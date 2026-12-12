import { ObjectId } from "mongodb";
import { Cart } from "..";
import { getDb } from "../../../db";
import { logCaught } from "../../../lib/story-log";
import { reserveComboUnits } from "./combo-quantity";

export async function reduceStock(cart: Cart) {
    await reserveComboUnits(cart);

    const db = getDb();
    const productsCollection = db.collection('products');
    for (const item of cart.data.items) {
        try {
            const productId = new ObjectId(item.productId);
            const quantityToReduce = item.quantity;
            
            const product = await productsCollection.findOne({ _id: productId });
            
            if (!product) {
                logCaught('Reduce stock failed', new Error('Product not found'), {
                    productId: item.productId,
                }, { siteId: cart.data.siteId });
                continue;
            }

            if (product.isDigital === true) {
                continue;
            }
            
            if (!product.productOptions || !Array.isArray(product.productOptions) || product.productOptions.length === 0) {
                logCaught('Reduce stock failed', new Error('Product has no options'), {
                    productId: item.productId,
                }, { siteId: cart.data.siteId });
                continue;
            }
            
            let optionToUpdate;
            let optionIdentifier = null;
            
            if (item.extras?.optionSlug) {
                optionToUpdate = product.productOptions.find((opt: any) => opt.slug === item.extras.optionSlug);
                optionIdentifier = item.extras.optionSlug;
                
                if (!optionToUpdate) {
                    console.warn(`Option with slug "${item.extras.optionSlug}" not found for product ${item.productId}. Using first option as fallback.`);
                    optionToUpdate = product.productOptions[0];
                    optionIdentifier = null;
                }
            } else if (item.extras?.optionTitle) {
                optionToUpdate = product.productOptions.find((opt: any) => opt.title === item.extras.optionTitle);
                optionIdentifier = item.extras.optionTitle;
                
                if (!optionToUpdate) {
                    console.warn(`Option with title "${item.extras.optionTitle}" not found for product ${item.productId}. Using first option as fallback.`);
                    optionToUpdate = product.productOptions[0];
                    optionIdentifier = null;
                }
            } else {
                optionToUpdate = product.productOptions[0];
            }
            
            const currentStock = optionToUpdate.stock || 0;
            const newStock = currentStock - quantityToReduce;
            const optionInStock = newStock > 0;
            
            const updatedProductOptions = product.productOptions.map((opt: any) => {
                if (opt.slug === optionToUpdate.slug) {
                    return {
                        ...opt,
                        stock: newStock,
                        inStock: optionInStock
                    };
                }
                return opt;
            });
            
            const rootInStock = updatedProductOptions.some((opt: any) => opt.inStock && opt.stock > 0);
            
            await productsCollection.updateOne(
                { _id: productId },
                {
                    $set: {
                        productOptions: updatedProductOptions,
                        inStock: rootInStock,
                        updatedAt: new Date()
                    }
                }
            );
            
        } catch (stockError) {
            logCaught('Reduce stock failed', stockError, {
                productId: item.productId,
            }, { siteId: cart.data.siteId });
        }
    }
}