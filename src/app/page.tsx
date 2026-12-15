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

const SUBJECT_NORM: Record<string, string> = {
  "analog circuits": "Analog Electronics",
  "analog circuit": "Analog Electronics",
  "analog communication systems": "Communications",
  "digital communication systems": "Communications",
  communications: "Communications",
  "control systems": "Control Systems",
  "control system": "Control Systems",
  "digital circuits": "Digital Electronics",
  "digital circuit": "Digital Electronics",
  "electronic devices": "Electronic Devices and Circuits",
  electromagnetics: "Electromagnetic Fields and Transmission Lines",
  "engineering mathematics": "Engineering Mathematics",
  "general aptitude": "General Aptitude",
  networks: "Network Theory",
  network: "Network Theory",
  "signals and systems": "Signals and Systems",
  "signal and systems": "Signals and Systems",
  coa: "Computer Organization",
  "computer organisation": "Computer Organization",
  "computer organization": "Computer Organization",
};

function normalizeMadeEasySubject(raw: string): string {
  return SUBJECT_NORM[raw.trim().toLowerCase()] ?? "Other";
}

export default async function HomePage() {
  const [pyqs, madeEasyTests, profilesState, cookieStore] = await Promise.all([
    readJson<PyqQuestion[]>("data/questions.json", []),
    readJson<MadeEasyTest[]>("data/made-easy-tests.json", []),
    readProfilesState(),
    cookies(),
  ]);

  // Only include Subjectwise & Topicwise Made Easy tests in Explore Archive (FLTs stay in /test only)
  const madeEasyQs = madeEasyTests
    .filter((t) => t.category === "Subjectwise" || t.category === "Topicwise")
    .flatMap((t) => {
      const rawSubj = t.subjects.find((s) => s !== "Technical (Core)") ?? t.subjects[0] ?? "Other";
      const mappedSubj = normalizeMadeEasySubject(rawSubj);
      const chapterLabel = `Made Easy ${t.category} — ${mappedSubj}`;
      return t.questions.map((q) => ({
        ...q,
        subject: mappedSubj,
        chapter: chapterLabel,
        topics: [t.category, mappedSubj, `Made Easy ${t.year === "gate_2026" ? "2026" : "2025"}`],
      }));
    });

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
