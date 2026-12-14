import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import type { PyqIndexMap } from "@/types/pyq";

const INDEX_PATH = path.join(process.cwd(), "data", "index.json");

async function readIndex(): Promise<PyqIndexMap> {
  try {
    const raw = await fs.readFile(INDEX_PATH, "utf-8");
    return JSON.parse(raw) as PyqIndexMap;
  } catch {
    return {};
  }
}

export async function GET() {
  const index = await readIndex();
  return NextResponse.json(index);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      uid: string;
      difficulty?: "easy" | "medium" | "difficult" | null;
      note?: string;
      bookmarked?: boolean;
    };

    if (!body.uid) {
      return NextResponse.json({ error: "Missing uid" }, { status: 400 });
    }

    const index = await readIndex();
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
      updatedAt: new Date().toISOString(),
    };

    if (!nextEntry.difficulty && !nextEntry.note && !nextEntry.bookmarked) {
      delete index[body.uid];
    } else {
      index[body.uid] = nextEntry;
    }

    await fs.mkdir(path.dirname(INDEX_PATH), { recursive: true });
    await fs.writeFile(INDEX_PATH, JSON.stringify(index, null, 2), "utf-8");
    return NextResponse.json({ ok: true, entry: index[body.uid] ?? null });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save index" },
      { status: 500 }
    );
  }
}
