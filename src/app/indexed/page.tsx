import fs from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
import { IndexedPyqsView } from "@/components/IndexedPyqsView";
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

export default async function IndexedPage() {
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
  const initialIndex = await readProfileIndex(activeId);

  return (
    <IndexedPyqsView
      questions={questions}
      initialIndex={initialIndex}
      initialProfilesState={effectiveState}
    />
  );
}
