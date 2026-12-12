export async function getRandomMessage(storeSettings: any, replyTarget: 'autoReplyDms' | 'autoReplyComments') {
    const choices = (storeSettings?.socialSettings[replyTarget] || []);
    if (choices.length === 0) {
        choices.push('Thanks for your engagement!');
    }

    return choices[Math.floor(Math.random() * choices.length)];
}