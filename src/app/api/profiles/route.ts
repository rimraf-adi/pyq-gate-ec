import { NextRequest, NextResponse } from "next/server";
import {
  readProfilesState,
  slugifyProfileId,
  writeProfileAttempts,
  writeProfileIndex,
  writeProfilesState,
} from "@/lib/profiles";

export async function GET() {
  const state = await readProfilesState();
  return NextResponse.json(state);
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action: "create" | "switch";
      name?: string;
      id?: string;
    };

    const state = await readProfilesState();

    if (body.action === "create") {
      const name = (body.name ?? "").trim();
      if (!name) {
        return NextResponse.json({ error: "Profile name is required" }, { status: 400 });
      }
      let baseId = slugifyProfileId(name);
      let candidate = baseId;
      let suffix = 2;
      while (state.profiles.some((p) => p.id === candidate)) {
        candidate = `${baseId}-${suffix++}`;
      }
      const newProfile = {
        id: candidate,
        name,
        createdAt: new Date().toISOString(),
      };
      state.profiles.push(newProfile);
      state.activeProfileId = candidate;
      await writeProfileIndex(candidate, {});
      await writeProfileAttempts(candidate, []);
      await writeProfilesState(state);
      return NextResponse.json(state);
    }

    if (body.action === "switch") {
      const id = body.id ?? "";
      if (!state.profiles.some((p) => p.id === id)) {
        return NextResponse.json({ error: "Profile not found" }, { status: 404 });
      }
      state.activeProfileId = id;
      await writeProfilesState(state);
      return NextResponse.json(state);
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update profiles" },
      { status: 500 }
    );
  }
}
