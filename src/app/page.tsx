import fs from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
import { PyqIndexer } from "@/components/PyqIndexer";
import { readProfileIndex, readProfilesState } from "@/lib/profiles";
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

export default async function HomePage() {
  const [pyqs, madeEasyTests, profilesState, cookieStore] = await Promise.all([
    readJson<PyqQuestion[]>("data/questions.json", []),
    readJson<MadeEasyTest[]>("data/made-easy-tests.json", []),
    readProfilesState(),
    cookies(),
  ]);
  const madeEasyQs = madeEasyTests.flatMap((t) => t.questions);
  const questions = [...pyqs, ...madeEasyQs];
  const cookiePid = cookieStore.get("gate_ec_profile")?.value;
  const activeId =
    cookiePid && profilesState.profiles.some((p) => p.id === cookiePid)
      ? cookiePid
      : profilesState.activeProfileId;
  const effectiveState = { ...profilesState, activeProfileId: activeId };
  const initialIndex = await readProfileIndex(activeId);

  return (
    <PyqIndexer
      questions={questions}
      initialIndex={initialIndex}
      initialProfilesState={effectiveState}
    />
  );
}
