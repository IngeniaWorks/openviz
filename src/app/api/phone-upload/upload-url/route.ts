import { db } from '@/lib/auth';
import { phoneUploadSessions } from '@/lib/db/schema';
import { getUploadUrl, s3Paths } from '@/lib/services/s3';
import { canStartUpload, sanitizeFileName } from '@/lib/services/phoneUpload';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

/**
 * Mints a presigned S3 PUT for a phone-upload session.
 *
 * The phone browser has no app session, so the session id is the capability.
 * It is therefore bounded (audit finding #2): the session must be unexpired,
 * not yet completed, and the file name is reduced to a safe single component
 * before it reaches the key.
 */
export async function POST(req: Request) {
    const { sessionId, fileName, mimeType } = await req.json();
    if (!sessionId || !fileName || !mimeType) {
        return NextResponse.json({ error: 'Missing fields' }, { status: 400 });
    }

    const rows = await db.select().from(phoneUploadSessions).where(eq(phoneUploadSessions.id, sessionId)).limit(1);
    if (!rows.length) return NextResponse.json({ error: 'Invalid session' }, { status: 404 });

    const session = rows[0];
    if (!canStartUpload(session)) {
        return NextResponse.json({ error: 'Session expired or already used' }, { status: 410 });
    }

    const safeFileName = sanitizeFileName(String(fileName));
    if (!safeFileName) {
        return NextResponse.json({ error: 'Invalid file name' }, { status: 400 });
    }

    const key = s3Paths.uploads(session.userId, `phone-${Date.now()}-${safeFileName}`);
    const uploadUrl = await getUploadUrl(key, String(mimeType));

    await db.update(phoneUploadSessions).set({
        status: 'uploading',
        fileName: safeFileName,
        mimeType: String(mimeType),
        s3Key: key,
        updatedAt: new Date(),
    }).where(eq(phoneUploadSessions.id, sessionId));

    return NextResponse.json({ uploadUrl, key });
}
