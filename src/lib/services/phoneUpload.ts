import type { phoneUploadSessions } from '@/lib/db/schema';

/**
 * Phone-upload session rules (audit finding #2).
 *
 * The phone opens the upload link in its own browser without an app session,
 * so the session id acts as a bearer capability. These helpers keep that
 * capability bounded: it expires, it is used once, and file names cannot
 * escape the user's upload prefix.
 */

/** A phone-upload link stops working this long after the session was created. */
export const PHONE_SESSION_TTL_MS = 15 * 60_000;

export type PhoneUploadSession = typeof phoneUploadSessions.$inferSelect;

/** True when the session may no longer be used (status or age). */
export function isSessionExpired(session: PhoneUploadSession, now: number = Date.now()): boolean {
    if (session.status === 'expired') return true;
    return now - session.createdAt.getTime() > PHONE_SESSION_TTL_MS;
}

/**
 * True when a session may still receive an upload URL. A completed session
 * is spent — handing out another URL would let a leaked link overwrite the
 * finished upload and flip the session back to 'uploading'.
 */
export function canStartUpload(session: PhoneUploadSession): boolean {
    return !isSessionExpired(session) && session.status !== 'completed';
}

/**
 * Reduces a client-supplied file name to a single safe path component:
 * no directories, no control characters, capped length. The result is only
 * ever used inside `uploads/<userId>/`, but a bounded component keeps keys
 * predictable and logs readable.
 */
export function sanitizeFileName(name: string): string {
    const base = name.split(/[/\\]/u).pop() ?? '';
    let cleaned = '';
    for (const char of base) {
        const code = char.charCodeAt(0);
        if (code >= 32 && code !== 127) cleaned += char;
    }
    return cleaned.slice(0, 200);
}
