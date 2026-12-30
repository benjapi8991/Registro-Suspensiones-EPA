import type { User } from 'firebase/auth';

export type EmailNotificationEventType =
  | 'access_request'
  | 'planning_upload'
  | 'evidence_upload';

export interface EmailNotificationPayload {
  eventType: EmailNotificationEventType;
  gardenName: string;
  recordDate?: string;
  fileName?: string;
  displayName?: string;
}

/**
 * Triggers a server-side email notification to the authorized institutional recipients.
 * Fails silently from the caller's perspective so logins and uploads are never blocked
 * if email delivery is temporarily unavailable or not yet configured.
 */
export async function sendInstitutionalEmailNotification(
  user: User,
  payload: EmailNotificationPayload,
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/send-notification-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        eventType: payload.eventType,
        gardenName: payload.gardenName,
        recordDate: payload.recordDate || '',
        fileName: payload.fileName || '',
        displayName: payload.displayName || user.displayName || '',
      }),
    });

    if (!res.ok) {
      return { sent: false, reason: `http_${res.status}` };
    }

    const data = (await res.json()) as { sent?: boolean; reason?: string };
    return { sent: Boolean(data.sent), reason: data.reason };
  } catch {
    return { sent: false, reason: 'network_error' };
  }
}
