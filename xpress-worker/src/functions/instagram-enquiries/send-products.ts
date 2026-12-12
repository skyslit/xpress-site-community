import { getHideProductPrice } from '../../utils/get-hide-product-price';

export type InstagramElementProduct = {
    name: string;
    price: number;
    url: string;
    imageUrl: string;
}
export async function sendProducts(connectedInstagramUserId: string, accessToken: string, products: InstagramElementProduct[], commentId?: string, recipientId?: string, currencySymbol: string = '₹') {
    if (!commentId && !recipientId) {
        throw new Error('Either commentId or recipientId must be provided');
    }

    const elements = products.map((product) => {
        const hidePrice = getHideProductPrice(product);
        const subtitle = hidePrice
            ? ''
            : `Price: ${currencySymbol}${Number(product.price).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;

        return {
            title: product.name,
            image_url: product.imageUrl,
            subtitle,
            default_action: {
                type: 'web_url',
                url: product.url,
            },
            buttons: [
                {
                    type: 'web_url',
                    url: product.url,
                    title: 'Buy Now'
                }
            ]
        };
    });

    const res = await fetch(`https://graph.instagram.com/v24.0/${connectedInstagramUserId}/messages`, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            messaging_product: "instagram",
            recipient: {
                ...(commentId ? { comment_id: commentId } : { id: recipientId }),
            },
            message: {
                attachment: {
                    type: "template",
                    payload: {
                        template_type: "generic",
                        elements
                    }
                }
            }
        })
    });

    const data = await res.json();

    if (!res.ok) {
        throw new Error(`Failed to send products: ${data?.error?.message}`);
    }

    return data;
}