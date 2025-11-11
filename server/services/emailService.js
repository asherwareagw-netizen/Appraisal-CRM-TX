import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendEmail({ to, cc, subject, body, fromEmail = 'onboarding@resend.dev', attachments = [] }) {
  try {
    if (!process.env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY environment variable is not set');
    }

    const emailData = {
      from: fromEmail,
      to: Array.isArray(to) ? to : [to],
      subject: subject,
      html: body,
    };

    if (cc) {
      emailData.cc = Array.isArray(cc) ? cc : [cc];
    }

    if (attachments && attachments.length > 0) {
      emailData.attachments = attachments;
    }

    const { data, error } = await resend.emails.send(emailData);

    if (error) {
      console.error('Resend API error:', error);
      return {
        success: false,
        error: error.message || 'Failed to send email',
        messageId: null
      };
    }

    console.log('Email sent successfully:', data);
    return {
      success: true,
      error: null,
      messageId: data.id
    };
  } catch (error) {
    console.error('Email service error:', error);
    return {
      success: false,
      error: error.message || 'Unexpected error sending email',
      messageId: null
    };
  }
}
