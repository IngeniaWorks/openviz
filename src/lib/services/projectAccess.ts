import { and, eq } from 'drizzle-orm';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import * as schema from '@/lib/db/schema';
import { projects, workspaceMemberships } from '@/lib/db/schema';

/**
 * Shared project/workspace access checks (audit finding #11).
 *
 * The scene → project → workspace-membership chain used to be copy-pasted
 * into every API route (projects, scenes, scenes/stream, collab-token,
 * viewed) with small drifts between copies. Routes must call these helpers
 * instead of re-implementing the chain, so the rule lives in one place and
 * is covered by tests.
 */

type Db = PostgresJsDatabase<typeof schema>;

export type ProjectAccessResult = {
    project: typeof projects.$inferSelect | null;
    allowed: boolean;
};

/**
 * True when the user holds a membership row in the workspace. This is the
 * only gate folders, workspace-scoped reads, and project access share.
 */
export async function canAccessWorkspace(db: Db, workspaceId: string, userId: string): Promise<boolean> {
    const membership = await db
        .select()
        .from(workspaceMemberships)
        .where(
            and(
                eq(workspaceMemberships.workspaceId, workspaceId),
                eq(workspaceMemberships.userId, userId),
            ),
        )
        .limit(1);

    return membership.length > 0;
}

/** A task-record row as far as the ownership decision is concerned. */
export type TaskOwnershipRow = { userId: string | null; projectId: string | null };

/**
 * Pure ownership decision for patching a task record (audit #3 follow-up).
 * Owned rows need the owner; rows tied to a real project need membership.
 * Rows with no owner (created before the user_id column existed) stay
 * patchable so pre-migration data does not 403 its creator — the POST
 * upsert claims them on the next write.
 */
export function isTaskPatchable(existing: TaskOwnershipRow, userId: string, projectAllowed: boolean): boolean {
    return existing.userId === null || existing.userId === userId || projectAllowed;
}

/**
 * Loads the project and checks workspace membership for the user.
 * Returns the project (or null) plus the access decision so routes can
 * answer 404 vs 403 distinctly, mirroring the previous per-route behavior.
 */
export async function canAccessProject(db: Db, projectId: string, userId: string): Promise<ProjectAccessResult> {
    const [project] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, projectId));

    if (!project) {
        return { project: null, allowed: false };
    }

    const allowed = await canAccessWorkspace(db, project.workspaceId, userId);
    return { project, allowed };
}
