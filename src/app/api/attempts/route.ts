import { NextRequest, NextResponse } from "next/server";
import {
  readProfileAttempts,
  readProfilesState,
  writeProfileAttempts,
} from "@/lib/profiles";
import type { TestAttempt } from "@/types/pyq";

export async function GET(req: NextRequest) {
  const state = await readProfilesState();
  const profileId = req.nextUrl.searchParams.get("profileId") || state.activeProfileId;
  const attempts = await readProfileAttempts(profileId);
  return NextResponse.json(attempts);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as TestAttempt & { profileId?: string };
    if (!body.id || !Array.isArray(body.questionUids)) {
      return NextResponse.json({ error: "Invalid attempt payload" }, { status: 400 });
    }
    const state = await readProfilesState();
    const profileId = body.profileId || state.activeProfileId;
    const { profileId: _omit, ...attempt } = body;
    void _omit;

    const attempts = await readProfileAttempts(profileId);
    const idx = attempts.findIndex((a) => a.id === attempt.id);
    if (idx >= 0) {
      attempts[idx] = attempt;
    } else {
      attempts.unshift(attempt);
    }
    await writeProfileAttempts(profileId, attempts);
    return NextResponse.json({ ok: true, attempt });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save attempt" },
      { status: 500 }
    );
  }
}
