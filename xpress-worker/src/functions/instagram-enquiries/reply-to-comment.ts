export async function replyToComment(commentId: string, message: string, accessToken: string) {
    const res = await fetch(`https://graph.instagram.com/${commentId}/replies?message=${message}&access_token=${accessToken}`, {
        method: 'POST',
    });

    const data = await res.json();

    if (res.status !== 200) {
        throw new Error(`Failed to reply to comment: ${data?.error?.message}`);
    }

    return data;
}