import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { mockClient } from 'aws-sdk-client-mock';

export const sesMock = mockClient(SESv2Client);

sesMock.on(SendEmailCommand).resolves({
    MessageId: 'test-message-id',
    $metadata: {},
});
