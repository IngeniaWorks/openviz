import { describe, it, expect } from 'vitest';
import { PHONE_SESSION_TTL_MS, canStartUpload, isSessionExpired, sanitizeFileName, type PhoneUploadSession } from './phoneUpload';

function sessionWithAge(ageMs: number, status: PhoneUploadSession['status'] = 'pending') {
    return {
        id: 's1',
        userId: 'u1',
        status,
        s3Key: null,
        fileName: null,
        mimeType: null,
        createdAt: new Date(Date.now() - ageMs),
        updatedAt: new Date(),
    };
}

describe('isSessionExpired', () => {
    it('is false for a fresh pending session', () => {
        expect(isSessionExpired(sessionWithAge(1000))).toBe(false);
    });

    it('is true once the TTL has passed', () => {
        expect(isSessionExpired(sessionWithAge(PHONE_SESSION_TTL_MS + 1))).toBe(true);
    });

    it('is true for an already-expired status even when fresh', () => {
        expect(isSessionExpired(sessionWithAge(1000, 'expired'))).toBe(true);
    });
});

describe('canStartUpload', () => {
    it('allows a fresh pending session', () => {
        expect(canStartUpload(sessionWithAge(1000))).toBe(true);
    });

    it('allows a fresh uploading session (retry after a failed PUT)', () => {
        expect(canStartUpload(sessionWithAge(1000, 'uploading'))).toBe(true);
    });

    it('refuses a completed session even within the TTL (regression: reusable link)', () => {
        expect(canStartUpload(sessionWithAge(1000, 'completed'))).toBe(false);
    });

    it('refuses an expired session', () => {
        expect(canStartUpload(sessionWithAge(1000, 'expired'))).toBe(false);
        expect(canStartUpload(sessionWithAge(PHONE_SESSION_TTL_MS + 1))).toBe(false);
    });
});

describe('sanitizeFileName', () => {
    it('strips directory components so the name cannot escape its prefix', () => {
        expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
        expect(sanitizeFileName('C:\\Windows\\system32\\x.png')).toBe('x.png');
    });

    it('removes control characters', () => {
        expect(sanitizeFileName('bad\u0000name\u001f.png')).toBe('badname.png');
    });

    it('caps the length', () => {
        const long = 'a'.repeat(500);
        expect(sanitizeFileName(long)).toHaveLength(200);
    });

    it('keeps normal names intact', () => {
        expect(sanitizeFileName('vacation photo (1).jpg')).toBe('vacation photo (1).jpg');
    });
});
