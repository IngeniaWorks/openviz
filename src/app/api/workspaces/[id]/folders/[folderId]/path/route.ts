import { auth } from "@/lib/auth";
import { db } from "@/lib/auth";
import { folders } from "@/lib/db/schema";
import { canAccessWorkspace } from "@/lib/services/projectAccess";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

export async function GET(
    _req: Request,
    { params }: { params: Promise<{ id: string; folderId: string }> }
) {
    const session = await auth();
    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { folderId } = await params;

    const [root] = await db
        .select({ id: folders.id, name: folders.name, parentId: folders.parentId, workspaceId: folders.workspaceId })
        .from(folders)
        .where(eq(folders.id, folderId))
        .limit(1);

    if (!root) {
        return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    if (!(await canAccessWorkspace(db, root.workspaceId, session.user.id))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const path: { id: string; name: string }[] = [];
    let currentId: string | null = root.id;

    while (currentId) {
        const [folder] = await db
            .select({ id: folders.id, name: folders.name, parentId: folders.parentId, workspaceId: folders.workspaceId })
            .from(folders)
            .where(eq(folders.id, currentId))
            .limit(1);

        // Stop at the workspace boundary: a stale/corrupt parentId must never
        // walk the chain into another workspace's folders.
        if (!folder || folder.workspaceId !== root.workspaceId) break;

        path.unshift({ id: folder.id, name: folder.name });
        currentId = folder.parentId;
    }

    return NextResponse.json(path);
}