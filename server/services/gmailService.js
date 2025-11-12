import { getGmailClient } from './googleOAuthService.js';

export async function sendGmailEmail({ userId, to, subject, body, attachments = [] }) {
  try {
    const gmail = await getGmailClient(userId);
    
    const messageParts = [
      `To: ${to}`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="boundary123"',
      '',
      '--boundary123',
      'Content-Type: text/html; charset=UTF-8',
      '',
      body,
    ];

    if (attachments && attachments.length > 0) {
      for (const attachment of attachments) {
        messageParts.push('--boundary123');
        messageParts.push(`Content-Type: ${attachment.contentType || 'application/pdf'}; name="${attachment.filename}"`);
        messageParts.push('Content-Transfer-Encoding: base64');
        messageParts.push(`Content-Disposition: attachment; filename="${attachment.filename}"`);
        messageParts.push('');
        messageParts.push(attachment.content);
      }
    }

    messageParts.push('--boundary123--');

    const rawMessage = messageParts.join('\r\n');
    const encodedMessage = Buffer.from(rawMessage).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

    const result = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedMessage,
      },
    });

    return {
      success: true,
      messageId: result.data.id,
    };
  } catch (error) {
    console.error('Gmail send error:', error);
    throw new Error(`Gmail API error: ${error.message}`);
  }
}

export async function scanGmailInbox({ userId, maxResults = 50 }) {
  try {
    const gmail = await getGmailClient(userId);
    
    const response = await gmail.users.messages.list({
      userId: 'me',
      maxResults,
      q: 'is:unread',
    });

    const messages = response.data.messages || [];
    const enrichedMessages = [];

    for (const message of messages) {
      const fullMessage = await gmail.users.messages.get({
        userId: 'me',
        id: message.id,
        format: 'full',
      });

      const headers = fullMessage.data.payload.headers;
      const from = headers.find(h => h.name.toLowerCase() === 'from')?.value || '';
      const subject = headers.find(h => h.name.toLowerCase() === 'subject')?.value || '';
      const date = headers.find(h => h.name.toLowerCase() === 'date')?.value || '';

      let body = '';
      if (fullMessage.data.payload.body.data) {
        body = Buffer.from(fullMessage.data.payload.body.data, 'base64').toString('utf-8');
      } else if (fullMessage.data.payload.parts) {
        const textPart = fullMessage.data.payload.parts.find(
          p => p.mimeType === 'text/plain' || p.mimeType === 'text/html'
        );
        if (textPart && textPart.body.data) {
          body = Buffer.from(textPart.body.data, 'base64').toString('utf-8');
        }
      }

      enrichedMessages.push({
        id: message.id,
        from,
        subject,
        body,
        receivedDate: new Date(date),
      });
    }

    return {
      success: true,
      messages: enrichedMessages,
    };
  } catch (error) {
    console.error('Gmail scan error:', error);
    return {
      success: false,
      error: error.message,
      messages: [],
    };
  }
}
