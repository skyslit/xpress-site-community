import { ObjectId } from "mongodb";
import * as categoryRepository from "../repositories/category-repository";
import * as productRepository from "../repositories/product-repository";
import { getDb } from "../db";
import { isPrebuiltPageId, resolvePrebuiltPageSlug } from "../prebuilt-pages";

/**
 * Resolves productId → productSlug (and category/page ids → slugs) on button actions
 * so `resolveButtonHref` can emit SEO-friendly URLs.
 */
export async function enrichButtonAction(action: any, siteId: string): Promise<void> {
    if (!action?.type || action.type === "no-link") return;

    if (action.type === "product" && action.productId) {
        const product = await productRepository.findById(action.productId, siteId);
        if (product?.slug) {
            action.productSlug = product.slug;
        }
        return;
    }

    if (action.type === "category" && action.categoryId) {
        const categories = await categoryRepository.findByIds([action.categoryId], siteId);
        const category = categories[0];
        if (category?.slug) {
            action.categorySlug = category.slug;
        }
        return;
    }

    if (action.type === "page" && action.pageId) {
        if (isPrebuiltPageId(action.pageId)) {
            const slug = resolvePrebuiltPageSlug(action.pageId);
            if (slug) {
                action.pageType = slug === "home" ? "home" : "custom";
                action.pageSlug = slug;
            }
            return;
        }

        if (!ObjectId.isValid(action.pageId)) {
            return;
        }

        const page = await getDb()
            .collection("pages")
            .findOne({
                siteId: ObjectId.createFromHexString(siteId),
                _id: ObjectId.createFromHexString(action.pageId),
            });

        if (page) {
            action.pageType = page.pageType || "custom";
            if (page.pageType === "home") {
                action.pageSlug = "home";
            } else if (page.slug) {
                action.pageSlug = page.slug;
            }
        }
    }
}

/** Batch-enrich button actions on a list of items (slides, collage cells, spotlights, etc.). */
export async function enrichButtonActionsInItems(
    items: any[],
    siteId: string,
    getAction: (item: any) => any = (item) => item?.buttonAction,
): Promise<void> {
    if (!items?.length) return;

    const productIds = [
        ...new Set(
            items
                .map((item) => {
                    const action = getAction(item);
                    return action?.type === "product" ? action.productId : null;
                })
                .filter((id): id is string => Boolean(id)),
        ),
    ];
    const categoryIds = [
        ...new Set(
            items
                .map((item) => {
                    const action = getAction(item);
                    return action?.type === "category" ? action.categoryId : null;
                })
                .filter((id): id is string => Boolean(id)),
        ),
    ];
    const pageIds = [
        ...new Set(
            items
                .map((item) => {
                    const action = getAction(item);
                    return action?.type === "page" ? action.pageId : null;
                })
                .filter((id): id is string => Boolean(id) && ObjectId.isValid(id)),
        ),
    ];

    const [products, categories, pages] = await Promise.all([
        productIds.length ? productRepository.findByIds(productIds, siteId) : [],
        categoryIds.length ? categoryRepository.findByIds(categoryIds, siteId) : [],
        pageIds.length
            ? getDb()
                  .collection("pages")
                  .find({
                      siteId: ObjectId.createFromHexString(siteId),
                      _id: {
                          $in: pageIds.map((id) => ObjectId.createFromHexString(id)),
                      },
                  })
                  .toArray()
            : [],
    ]);

    const productSlugById = new Map(
        products.map((product) => [String(product._id), product.slug] as const),
    );
    const categorySlugById = new Map(
        categories.map((category) => [String(category._id), category.slug] as const),
    );
    const pageById = new Map(pages.map((page) => [String(page._id), page] as const));

    for (const item of items) {
        const action = getAction(item);
        if (!action) continue;

        if (action.type === "product" && action.productId) {
            const slug = productSlugById.get(String(action.productId));
            if (slug) {
                action.productSlug = slug;
            }
        }

        if (action.type === "category" && action.categoryId) {
            const slug = categorySlugById.get(String(action.categoryId));
            if (slug) {
                action.categorySlug = slug;
            }
        }

        if (action.type === "page" && action.pageId) {
            if (isPrebuiltPageId(action.pageId)) {
                const slug = resolvePrebuiltPageSlug(action.pageId);
                if (slug) {
                    action.pageType = slug === "home" ? "home" : "custom";
                    action.pageSlug = slug;
                }
                continue;
            }

            const page = pageById.get(String(action.pageId));
            if (page) {
                action.pageType = page.pageType || "custom";
                if (page.pageType === "home") {
                    action.pageSlug = "home";
                } else if (page.slug) {
                    action.pageSlug = page.slug;
                }
            }
        }
    }
}
