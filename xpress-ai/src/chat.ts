import { DynamicStructuredTool, DynamicTool } from '@langchain/core/tools';
import { concat } from '@langchain/core/utils/stream';
import { MemorySaver } from '@langchain/langgraph';
import { createReactAgent } from '@langchain/langgraph/prebuilt';
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { ChatOpenAI } from '@langchain/openai';
import fs from 'fs';
import path from 'path';
import z from 'zod';
import { getDb } from './db';
import { ObjectId } from 'mongodb';
import { getWebsiteData } from './website-to-markdown';
import moment from 'moment-timezone';

async function summariseMessages(messages: any[], chatContext: any, lastSummarisedMessageId: string | null) {
    const summariserModel = new ChatOpenAI({
        temperature: 0,
        model: 'gpt-4.1-2025-04-14'
    });

    let previousSummary = chatContext?.summary || 'Not available, start summarising the conversation';
    
    const formattedMessages = messages.filter((m) => m.type !== 'tool').map((m) => {
        let contents: string[] = [''];
        let role = m.type;

        if (typeof m.data.content === 'string') {
            contents.push(`Content: ${m.data.content}`);
        }

        if (m.data?.tool_calls?.length > 0) {
            for (const toolCall of m.data.tool_calls) {
                contents.push(`Tool call: ${toolCall.name}`);
                contents.push(`Tool call arguments: ${JSON.stringify(toolCall.args)}`);
            }
        }

        return [
            `Role: ${role}`,
            contents.map((c) => `  - ${c}`).join('\n')
        ].join('\n')
    })

    const summary = await summariserModel.invoke([
        new SystemMessage({
            content: [
                'You are a summariser agent that is integrated into a chat based agent product',
                'Your primary goal is to summarise the conversation between the user and the agent in a way that is precise and concise.',
                'The objective is to reduce the number of message token in the conversation, so users can chat longer without worrying about the token limit',
                'Example format of the summary:',
                'The user asked about X, Y, and the assistant provided Z',
                'You will be provided both the current summary and the new messages to summarise, you should update the summary to include the new messages',
                '---',
                `Summary so far: ${previousSummary}`,
                `Conversation so far:`,
                ...formattedMessages
            ].join('\n')
        })
    ]);

    let newSummary = summary?.content || '';

    await getDb().collection('chat_threads').updateOne({ _id: ObjectId.createFromHexString(String(chatContext._id)) }, {
        $set: {
            summary: newSummary,
            lastSummarisedMessageId
        }
    });

    return newSummary;
}

async function shrinkMessages(messages: any[], chatContext: any) {
    let preservedMessages: any[] = [];
    let messagesToSummarize: any[] = [];

    let numberOfMessagesPushed = 0;
    let mode: 'preserve' | 'summarize' = 'preserve';
    let lastSummarisedMessageId: string | null = chatContext?.lastSummarisedMessageId || null;

    for (let i = messages.length - 1; i >= 0; i--) {
        const message = messages[i];
        if (mode === 'preserve') {
    
            preservedMessages.unshift(message);
            numberOfMessagesPushed++;
    
            if (numberOfMessagesPushed >= 5 && message.type === 'ai') {
                mode = 'summarize';
            }
        } else {
            if (message.data.id === lastSummarisedMessageId) {
                break;
            }

            messagesToSummarize.unshift(message);
        }
    }

    if (messagesToSummarize.length > 0) {
        lastSummarisedMessageId = messagesToSummarize[messagesToSummarize.length - 1].data.id;
    }

    const summary = await summariseMessages(messagesToSummarize, chatContext, lastSummarisedMessageId);

    return {
        summary,
        preservedMessages,
        messagesToSummarize
    }
}

export async function chat(siteId: string, message: string, threadId?: string) {
    const systemPrompt = fs.readFileSync(path.join(process.cwd(), 'prompts', 'website-chat.md'), 'utf8');
    if (!message) {
        throw new Error('No message provided');
    }

    let chatThread: any = null;
    let shouldSetThreadId = false;

    if (threadId) {
        chatThread = await getDb().collection('chat_threads').findOne({ _id: ObjectId.createFromHexString(threadId) });
    }

    if (!chatThread) {
        chatThread = {
            messages: [],
            siteId,
            createdAt: moment().utc().toDate()
        }

        const op = await getDb().collection('chat_threads').insertOne(chatThread);

        threadId = String(op.insertedId);
        
        shouldSetThreadId = true;
    }

    chatThread.messages.push((new HumanMessage({ content: message })).toDict());

    const agentTools: any[] = [
        new DynamicTool({
            name: 'show_contact_card',
            description: 'Show a contact card which users can click to get the contact information',
            func: async () => {
                await getDb().collection('chat_threads').updateOne({ _id: ObjectId.createFromHexString(threadId) }, { $set: { contactCardShown: true } });

                return 'Contact card with option to make call or send email is shown to the user (in chat). Also user can copy the contact information to clipboard.';
            }
        }),
        new DynamicTool({
            name: 'show_location_card',
            description: 'Show a location card which users can click to get the location on map',
            func: async () => {
                await getDb().collection('chat_threads').updateOne({ _id: ObjectId.createFromHexString(threadId) }, { $set: { locationCardShown: true } });

                return 'Location card with a google map iframe and Get Direction button is shown to the user (in chat)';
            }
        }),
        new DynamicStructuredTool({
            name: 'show_estimate_card',
            description: [
                'Show a estimate card which users can click to get the estimate for the services',
                'If the website does not provide the estimate, you can inform user that we don\'t have the estimate for the services, instead suggest user to contact us for a detailed estimate'
            ].join('\n'),
            schema: z.object({
                lineItems: z.array(
                    z.object({
                        description: z.string().describe('Description of the line item'),
                        price: z.number().describe('Total price of the line item'),
                    })
                ),
                priceIncludesTax: z.enum(['yes', 'no', 'may-be']).describe('Whether the price above includes tax or not'),
                currency: z.enum(['INR'])
            }),
            func: async ({ lineItems, priceIncludesTax, currency }) => {
                await getDb().collection('chat_threads').updateOne({ _id: ObjectId.createFromHexString(threadId) }, { $set: { estimateCardShown: true } });
                await getDb().collection('estimates').insertOne({
                    siteId,
                    threadId,
                    lineItems,
                    priceIncludesTax,
                    currency,
                    createdAt: new Date()
                })

                return 'Estimate card shown';
            }
        }),
        new DynamicStructuredTool({
            name: 'request_call_back',
            description: 'Request a call back from the user',
            schema: z.object({
                name: z.string().describe('Name of the user who is requesting the call back'),
                phone: z.string().describe('Phone number of the user who is requesting the call back'),
                email: z.string().optional().describe('Email of the user who is requesting the call back'),
                message: z.string().optional().describe('Message from the user who is requesting the call back. Try to summarise it based on the conversation so far'),
                preferredCallbackTime: z.string().optional().describe('Preferred time for the callback. If not provided, use the business hours'),
            }),
            func: async ({ name, phone, email, message, preferredCallbackTime }) => {
                await getDb().collection('chat_threads').updateOne({ _id: ObjectId.createFromHexString(threadId) }, { $set: { callBackRequested: true } });
                await getDb().collection('callback_requests').insertOne({
                    siteId,
                    threadId,
                    name,
                    phone,
                    email,
                    message,
                    preferredCallbackTime,
                    createdAt: new Date()
                });

                return 'Call back request sent to the business';
            }
        })
    ];

    const agentModel = new ChatOpenAI({
        temperature: 0,
        model: 'gpt-4.1-2025-04-14'
    });

    const agentCheckpointer = new MemorySaver();
    const agent = createReactAgent({
        llm: agentModel,
        tools: agentTools,
        checkpointSaver: agentCheckpointer,
    });

    const { preservedMessages, summary } = await shrinkMessages(chatThread.messages, chatThread);

    const messages: any[] = preservedMessages.map((m: any) => {
        switch (m.type) {
            case 'human':
                return new HumanMessage(m.data);
            case 'ai':
                return new AIMessage(m.data);
            case 'tool':
                return new ToolMessage(m.data);
        }
    });

    let gathered: any[] = [];

    console.log('Streaming...');

    const encoder = new TextEncoder();

    const websiteData = await getWebsiteData(siteId);

    const stream = new ReadableStream({
        async start(controller) {
            const msgs = [
                new SystemMessage({
                    content: [
                        systemPrompt,
                        '---',
                        `Current date and time: ${moment().tz('Asia/Kolkata').format('DD MMM YYYY, dddd h:mm A')}`,
                        '---',
                        'Please find below the extracted data from the website:',
                        websiteData,
                        '---',
                        ...(() => {
                            if (summary) {
                                return [
                                    '---',
                                    'Summary of the conversation so far:',
                                    summary
                                ]
                            }
                            return []
                        })()
                    ].join('\n')
                }),
                ...messages
            ]

            let controllerClosed = false;

            controller.enqueue(encoder.encode(`${JSON.stringify({ type: 'set-thread-id', data: { threadId } })}\n`));

            try {
                for await (const chunk of await agent.stream({
                    messages: msgs
                }, { configurable: { thread_id: "123" }, streamMode: 'messages', recursionLimit: 100 })) {
                  //  console.log('Pushing chunk...');
                    // await new Promise(resolve => setTimeout(resolve, 200));
                    if (gathered.length === 0) {
                        gathered.push(chunk[0]);
                    } else {
                        const lastMessageId = gathered[gathered.length - 1]?.id;
                        // @ts-ignore
                        if (chunk[0].id !== lastMessageId) {
                            gathered.push(chunk[0]);
                        } else {
                            gathered[gathered.length - 1] = concat(gathered[gathered.length - 1], chunk[0]);
                        }
                    }
    
                    if (!controllerClosed) {
                        // @ts-ignore
                        controller.enqueue(encoder.encode(`${JSON.stringify(chunk[0].toDict())}\n`));
                    }
                }

                if (!controllerClosed) {
                    controller.close();
                    controllerClosed = true;
                }

                if (gathered.length > 0) {
                    chatThread.messages.push(...gathered.map((g) => g.toDict()));
                    await getDb().collection('chat_threads').updateOne({ _id: ObjectId.createFromHexString(threadId) }, { $set: { messages: chatThread.messages } }, { upsert: true });
                } 
            } catch (e: any) {
                if (!controllerClosed) {
                    controller.enqueue(encoder.encode(`${JSON.stringify({
                        type: 'error',
                        data: {
                            content: e.message
                        }
                    })}\n`));
                    
                    controller.close();
                    controllerClosed = true;
                }
            }
        }
    });

    return {
        stream,
        cancel: () => {

        }
    };
}