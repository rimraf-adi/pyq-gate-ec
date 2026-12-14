import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import type { TestAttempt } from "@/types/pyq";

const ATTEMPTS_PATH = path.join(process.cwd(), "data", "attempts.json");

async function readAttempts(): Promise<TestAttempt[]> {
  try {
    const raw = await fs.readFile(ATTEMPTS_PATH, "utf-8");
    return JSON.parse(raw) as TestAttempt[];
  } catch {
    return [];
  }
}

export async function GET() {
  const attempts = await readAttempts();
  return NextResponse.json(attempts);
}

export async function POST(req: NextRequest) {
  try {
    const attempt = (await req.json()) as TestAttempt;
    if (!attempt.id || !Array.isArray(attempt.questionUids)) {
      return NextResponse.json({ error: "Invalid attempt payload" }, { status: 400 });
    }
    const attempts = await readAttempts();
    const idx = attempts.findIndex((a) => a.id === attempt.id);
    if (idx >= 0) {
      attempts[idx] = attempt;
    } else {
      attempts.unshift(attempt);
    }
    await fs.mkdir(path.dirname(ATTEMPTS_PATH), { recursive: true });
    await fs.writeFile(ATTEMPTS_PATH, JSON.stringify(attempts, null, 2), "utf-8");
    return NextResponse.json({ ok: true, attempt });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save attempt" },
      { status: 500 }
    );
  }
}
