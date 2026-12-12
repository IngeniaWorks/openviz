import { describe, it, expect } from 'vitest';
import { projects, workspaceMemberships } from '@/lib/db/schema';
import { canAccessProject, canAccessWorkspace, isTaskPatchable } from './projectAccess';

/**
 * Minimal structural fake of the Drizzle query chain used by the helpers:
 * `db.select().from(table).where(...)` is awaitable, and `.limit(1)` is too.
 */
interface FakeRow {
    id?: string;
    workspaceId?: string;
    userId?: string;
}

function createFakeDb(rows: { projects?: FakeRow[]; memberships?: FakeRow[] }) {
    const resultFor = (table: unknown): FakeRow[] => {
        if (table === projects) return rows.projects ?? [];
        if (table === workspaceMemberships) return rows.memberships ?? [];
        throw new Error('unexpected table in query');
    };

    const makeChain = (table: unknown) => {
        const result = resultFor(table);
        const chain = {
            limit: () => Promise.resolve(result),
            then: (
                onFulfilled: (value: FakeRow[]) => unknown,
                onRejected?: (reason: unknown) => unknown,
            ) => Promise.resolve(result).then(onFulfilled, onRejected),
        };
        return chain;
    };

    const db = {
        select: () => ({
            from: (table: unknown) => ({
                where: () => makeChain(table),
            }),
        }),
    };

    return db as unknown as Parameters<typeof canAccessProject>[0];
}

const project = { id: 'p1', workspaceId: 'w1' };
const membership = { workspaceId: 'w1', userId: 'u1' };

describe('canAccessProject', () => {
    it('allows a user with a membership in the project workspace', async () => {
        const db = createFakeDb({ projects: [project], memberships: [membership] });
        const result = await canAccessProject(db, 'p1', 'u1');
        expect(result.allowed).toBe(true);
        expect(result.project).toEqual(project);
    });

    it('denies a user without a membership and still returns the project', async () => {
        const db = createFakeDb({ projects: [project], memberships: [] });
        const result = await canAccessProject(db, 'p1', 'u2');
        expect(result.allowed).toBe(false);
        expect(result.project).toEqual(project);
    });

    it('reports no project (and denies) when the project does not exist', async () => {
        const db = createFakeDb({ projects: [], memberships: [membership] });
        const result = await canAccessProject(db, 'missing', 'u1');
        expect(result.allowed).toBe(false);
        expect(result.project).toBeNull();
    });
});

describe('canAccessWorkspace', () => {
    it('is true when a membership row exists', async () => {
        const db = createFakeDb({ memberships: [membership] });
        await expect(canAccessWorkspace(db, 'w1', 'u1')).resolves.toBe(true);
    });

    it('is false when the user has no membership row', async () => {
        const db = createFakeDb({ memberships: [] });
        await expect(canAccessWorkspace(db, 'w1', 'u2')).resolves.toBe(false);
    });
});

describe('isTaskPatchable', () => {
    it('allows the owning user', () => {
        expect(isTaskPatchable({ userId: 'u1', projectId: null }, 'u1', false)).toBe(true);
    });

    it('refuses another user when the row has no project', () => {
        expect(isTaskPatchable({ userId: 'u1', projectId: null }, 'u2', false)).toBe(false);
    });

    it('allows another user who belongs to the row project', () => {
        expect(isTaskPatchable({ userId: 'u1', projectId: 'p1' }, 'u2', true)).toBe(true);
    });

    it('allows patching unowned (pre-migration) rows (regression: creator locked out)', () => {
        expect(isTaskPatchable({ userId: null, projectId: null }, 'u2', false)).toBe(true);
    });
});
