import { NextRequest, NextResponse } from "next/server";
import {
  readProfileIndex,
  readProfilesState,
  writeProfileIndex,
} from "@/lib/profiles";

export async function GET(req: NextRequest) {
  const state = await readProfilesState();
  const profileId = req.nextUrl.searchParams.get("profileId") || state.activeProfileId;
  const index = await readProfileIndex(profileId);
  return NextResponse.json(index);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      uid: string;
      profileId?: string;
      difficulty?: "easy" | "medium" | "difficult" | null;
      note?: string;
      bookmarked?: boolean;
      solved?: boolean;
      solvedCorrect?: boolean;
    };

    if (!body.uid) {
      return NextResponse.json({ error: "Missing uid" }, { status: 400 });
    }

    const state = await readProfilesState();
    const profileId = body.profileId || state.activeProfileId;
    const index = await readProfileIndex(profileId);
    const existing = index[body.uid] ?? { updatedAt: new Date().toISOString() };

    const nextEntry = {
      ...existing,
      ...(body.difficulty === null
        ? { difficulty: undefined }
        : body.difficulty !== undefined
        ? { difficulty: body.difficulty }
        : {}),
      ...(body.note !== undefined ? { note: body.note } : {}),
      ...(body.bookmarked !== undefined ? { bookmarked: body.bookmarked } : {}),
      ...(body.solved !== undefined ? { solved: body.solved } : {}),
      ...(body.solvedCorrect !== undefined ? { solvedCorrect: body.solvedCorrect } : {}),
      updatedAt: new Date().toISOString(),
    };

    if (!nextEntry.difficulty && !nextEntry.note && !nextEntry.bookmarked && !nextEntry.solved) {
      delete index[body.uid];
    } else {
      index[body.uid] = nextEntry;
    }

    await writeProfileIndex(profileId, index);
    return NextResponse.json({ ok: true, entry: index[body.uid] ?? null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save index" },
      { status: 500 }
    );
  }
}
