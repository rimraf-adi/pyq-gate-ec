import fs from "fs/promises";
import path from "path";
import { PyqIndexer } from "@/components/PyqIndexer";
import { readProfileIndex, readProfilesState } from "@/lib/profiles";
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

export default async function HomePage() {
  const [questions, profilesState] = await Promise.all([
    loadQuestions(),
    readProfilesState(),
  ]);
  const initialIndex = await readProfileIndex(profilesState.activeProfileId);

  return (
    <PyqIndexer
      questions={questions}
      initialIndex={initialIndex}
      initialProfilesState={profilesState}
    />
  );
}
