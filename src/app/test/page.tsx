import fs from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
import { TestSolver } from "@/components/TestSolver";
import {
  readProfileAttempts,
  readProfileIndex,
  readProfilesState,
} from "@/lib/profiles";
import type { MadeEasyTest, PyqQuestion } from "@/types/pyq";

export const dynamic = "force-dynamic";

async function readJson<T>(relPath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), relPath), "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default async function TestPage() {
  const [questions, madeEasyTests, profilesState, cookieStore] = await Promise.all([
    readJson<PyqQuestion[]>("data/questions.json", []),
    readJson<MadeEasyTest[]>("data/made-easy-tests.json", []),
    readProfilesState(),
    cookies(),
  ]);
  const cookiePid = cookieStore.get("gate_ec_profile")?.value;
  const activeId =
    cookiePid && profilesState.profiles.some((p) => p.id === cookiePid)
      ? cookiePid
      : profilesState.activeProfileId;
  const effectiveState = { ...profilesState, activeProfileId: activeId };
  const [initialIndex, initialAttempts] = await Promise.all([
    readProfileIndex(activeId),
    readProfileAttempts(activeId),
  ]);

  return (
    <TestSolver
      questions={questions}
      madeEasyTests={madeEasyTests}
      initialIndex={initialIndex}
      initialAttempts={initialAttempts}
      initialProfilesState={effectiveState}
    />
  );
}
