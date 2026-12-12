export type InstagramElementProduct = {
    name: string;
    price: number;
    url: string;
    imageUrl: string
}

export async function sendDm(connectedInstagramUserId: string, accessToken: string, message: string, commentId?: string, recipientId?: string) {
    if (!commentId && !recipientId) {
        throw new Error('Either commentId or recipientId must be provided');
    }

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
                text: message
            }
        })
    });

    const data = await res.json();

    if (!res.ok) {
        throw new Error(`Failed to send DM: ${data?.error?.message}`);
    }

    return data;
}