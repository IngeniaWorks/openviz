import { db } from '@/lib/auth';
import { phoneUploadSessions } from '@/lib/db/schema';
import { isSessionExpired } from '@/lib/services/phoneUpload';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

/**
 * Marks a phone-upload session completed.
 *
 * The phone browser has no app session, so the session id is the capability.
 * Completion is bounded (audit finding #2): the session must be unexpired and
 * in the 'uploading' state (upload-url ran), and the stored s3Key/fileName/
 * mimeType win — the caller can no longer point a session at an arbitrary key.
 */
export async function POST(req: Request) {
    const { sessionId } = await req.json();
    if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });

    const rows = await db.select().from(phoneUploadSessions).where(eq(phoneUploadSessions.id, sessionId)).limit(1);
    if (!rows.length) return NextResponse.json({ error: 'Invalid session' }, { status: 404 });

    const session = rows[0];
    if (isSessionExpired(session)) {
        return NextResponse.json({ error: 'Session expired' }, { status: 410 });
    }
    if (session.status === 'completed') {
        return NextResponse.json({ error: 'Session already used' }, { status: 410 });
    }
    if (session.status !== 'uploading' || !session.s3Key) {
        return NextResponse.json({ error: 'Upload not started' }, { status: 409 });
    }

    await db.update(phoneUploadSessions).set({
        status: 'completed',
        updatedAt: new Date(),
    }).where(eq(phoneUploadSessions.id, sessionId));

    return NextResponse.json({ success: true });
}
