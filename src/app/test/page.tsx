import fs from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
import { TestSolver } from "@/components/TestSolver";
import {
  readProfileAttempts,
  readProfileIndex,
  readProfilesState,
} from "@/lib/profiles";
import type { PyqQuestion } from "@/types/pyq";

export const dynamic = "force-dynamic";

async function loadQuestions(): Promise<PyqQuestion[]> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), "data", "questions.json"), "utf-8");
    return JSON.parse(raw) as PyqQuestion[];
  } catch {
    return [];
  }
}

export default async function TestPage() {
  const [questions, profilesState, cookieStore] = await Promise.all([
    loadQuestions(),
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
      initialIndex={initialIndex}
      initialAttempts={initialAttempts}
      initialProfilesState={effectiveState}
    />
  );
}
