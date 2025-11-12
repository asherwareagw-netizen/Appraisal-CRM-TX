import { getCalendarClient } from './googleOAuthService.js';

export async function createCalendarEvent({ userId, summary, description, startTime, endTime, location }) {
  try {
    const calendar = await getCalendarClient(userId);
    
    const event = {
      summary,
      description,
      location,
      start: {
        dateTime: startTime,
        timeZone: 'America/Chicago',
      },
      end: {
        dateTime: endTime,
        timeZone: 'America/Chicago',
      },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 24 * 60 },
          { method: 'popup', minutes: 60 },
        ],
      },
    };

    const result = await calendar.events.insert({
      calendarId: 'primary',
      requestBody: event,
    });

    return {
      success: true,
      eventId: result.data.id,
      eventLink: result.data.htmlLink,
    };
  } catch (error) {
    console.error('Google Calendar create event error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

export async function updateCalendarEvent({ userId, eventId, summary, description, startTime, endTime, location }) {
  try {
    const calendar = await getCalendarClient(userId);
    
    const event = {
      summary,
      description,
      location,
      start: {
        dateTime: startTime,
        timeZone: 'America/Chicago',
      },
      end: {
        dateTime: endTime,
        timeZone: 'America/Chicago',
      },
    };

    const result = await calendar.events.update({
      calendarId: 'primary',
      eventId,
      requestBody: event,
    });

    return {
      success: true,
      eventId: result.data.id,
    };
  } catch (error) {
    console.error('Google Calendar update event error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

export async function deleteCalendarEvent({ userId, eventId }) {
  try {
    const calendar = await getCalendarClient(userId);
    
    await calendar.events.delete({
      calendarId: 'primary',
      eventId,
    });

    return {
      success: true,
    };
  } catch (error) {
    console.error('Google Calendar delete event error:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}
