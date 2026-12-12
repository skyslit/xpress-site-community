import { getDb } from "../../core/db";

export type EnquiryProcessStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type CommentOnPost = {
    _id?: any;
    processStatus?: EnquiryProcessStatus;
    type: 'comment-on-post';
    receivedAt: Date;
    date: Date;
    connectedInstagramUserId: string;
    fromInstagramUserId: string;
    commentId: string
    postId: string;
    text: string;
    senderUsername: string;
    identified: boolean;
}

export type ReplyToStory = {
    _id?: any;
    processStatus?: EnquiryProcessStatus;
    type: 'reply-to-story';
    receivedAt: Date;
    date: Date;
    connectedInstagramUserId: string;
    senderInstagramUserId: string;
    replyToStoryId: string;
    postId: string;
    text: string;
    senderUsername: string;
    identified: boolean;
}

// Reference below:

// {
//     webhookBody: {
//       entry: [
//         {
//           id: '17841448719343615',
//           time: 1783183023,
//           changes: [
//             {
//               value: {
//                 from: { id: '1959384484670077', username: 'd.shahabaz' },
//                 media: { id: '18111658825588164', media_product_type: 'FEED' },
//                 id: '18188860714381325',
//                 text: 'link'
//               },
//               field: 'comments'
//             }
//           ]
//         }
//       ],
//       object: 'instagram'
//     }
//   }
  
  
  
//   {
//     webhookBody: {
//       object: 'instagram',
//       entry: [
//         {
//           time: 1783183453775,
//           id: '17841448719343615',
//           messaging: [
//             {
//               sender: { id: '1959384484670077' },
//               recipient: { id: '17841448719343615' },
//               timestamp: 1783183450917,
//               message: {
//                 mid: 'aWdfZAG1faXRlbToxOklHTWVzc2FnZAUlEOjE3ODQxNDQ4NzE5MzQzNjE1OjM0MDI4MjM2Njg0MTcxMDMwMTI0NDI2MDEwMTY3MjM4OTE1Mjg5NjozMjg5MzkyODc1NTU1NzUzMDU5MDU2OTE5NTg0ODU5NzUwNAZDZD',
//                 text: 'Hi',
//                 reply_to: {
//                   story: {
//                     url: 'https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=18020567567852045&signature=Ab2mu7UW7XM4G0eMLD5dvh41CJq3YwFpkoN6qPwoWoVQJQ-RxP_5qAqlPLD_aUMo05XeCH5zLrYXtfoI3vezjtgbksGDoYk4tynFBU9xuSdJhHdQuOgg_fznT6WdbM9ptomp9HVhGIohiqBrFwR1tFjk90kNpUMn4I9_4mL9IrhtC5RS-4qGw1d04CS3U0RvC_bCxScuuVC4FGq3Cr5VgMf8yzp1GUVG',
//                     id: '18020567567852045'
//                   }
//                 }
//               }
//             }
//           ]
//         }
//       ]
//     }
//   }
  

export type Enquiry = CommentOnPost | ReplyToStory;

export function extractEnquiries(webhookBody: any): Array<Enquiry> {
    const enquiries: Array<Enquiry> = [];

    if (Array.isArray(webhookBody?.entry)) {
        for (const entry of webhookBody.entry) {
            const connectedInstagramUserId = entry?.id;
            try {
                const date = new Date(entry?.time * 1000);
                // Process comments on posts
                if (Array.isArray(entry?.changes)) {
                    for (const change of entry.changes) {
                        if (change?.field === 'comments') {
                            if (typeof change?.value === 'object') {
                                const { from, media, text, id } = change.value;
                                const fromInstagramUserId = from?.id;

                                if (fromInstagramUserId !== connectedInstagramUserId) {
                                    enquiries.push({
                                        type: 'comment-on-post',
                                        receivedAt: new Date(),
                                        date,
                                        connectedInstagramUserId,
                                        fromInstagramUserId,
                                        postId: media?.id,
                                        text,
                                        commentId: id,
                                        senderUsername: from?.username || null,
                                        identified: true,
                                    });
                                }
                            }
                        }
                    }
                }

                // Process replies to stories
                if (Array.isArray(entry?.messaging)) {
                    for (const item of entry.messaging) {
                        if (typeof item === 'object') {
                            const { sender, recipient, timestamp, message } = item;
                            const date = new Date(timestamp);
                            const replyToStoryId = message?.reply_to?.story?.id;
                            const senderInstagramUserId = sender?.id;

                            if (senderInstagramUserId !== connectedInstagramUserId) {
                                enquiries.push({
                                    type: 'reply-to-story',
                                    connectedInstagramUserId,
                                    receivedAt: new Date(),
                                    date,
                                    text: message?.text,
                                    replyToStoryId,
                                    postId: replyToStoryId,
                                    senderInstagramUserId,
                                    senderUsername: null,
                                    identified: false,
                                });
                            }
                        }
                    }
                }
            } catch (e) {
                console.error(e);
            }
        }
    }



    return enquiries;
}

export async function identifyUsernameInStoryReply(enquiry: Enquiry, accessToken: string) {
    if (!enquiry?._id) {
        throw new Error('Enquiry ID is required');
    }

    if (enquiry.type === 'reply-to-story') {
        const senderInstagramUserId = enquiry.senderInstagramUserId;

        if (!senderInstagramUserId) {
            throw new Error('Sender Instagram user ID is required');
        }

        const res = await fetch(`https://graph.instagram.com/v25.0/me/conversations?platform=instagram&user_id=${senderInstagramUserId}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });

        const conversations = await res.json();

        const db = getDb();
        for (const conversation of (conversations?.data || [])) {
            const conversationId = conversation?.id;
            if (conversationId) {
                const res = await fetch(`https://graph.instagram.com/v25.0/${conversationId}?fields=participants`, {
                    method: 'GET',
                    headers: {
                        'Authorization': `Bearer ${accessToken}`
                    }
                });

                const participantsData = await res.json();
                const participants = Array.isArray(participantsData?.participants?.data) ? participantsData?.participants?.data : [participantsData?.participants?.data];
                const participantUsername = participants?.find((p: any) => p.id === senderInstagramUserId)?.username;

                if (participantUsername) {
                    const collection = db.collection('instagram-enquiries-v2');
                    const result = await collection.updateOne({ _id: enquiry._id }, { $set: { senderUsername: participantUsername, identified: true } });
                    break;
                }
            }
        }
    }
}