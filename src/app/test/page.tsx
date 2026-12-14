import fs from "fs/promises";
import path from "path";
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
  const [questions, profilesState] = await Promise.all([
    loadQuestions(),
    readProfilesState(),
  ]);
  const [initialIndex, initialAttempts] = await Promise.all([
    readProfileIndex(profilesState.activeProfileId),
    readProfileAttempts(profilesState.activeProfileId),
  ]);

  return (
    <TestSolver
      questions={questions}
      initialIndex={initialIndex}
      initialAttempts={initialAttempts}
      initialProfilesState={profilesState}
    />
  );
}
