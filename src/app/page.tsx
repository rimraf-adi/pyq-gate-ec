import fs from "fs/promises";
import path from "path";
import { PyqIndexer } from "@/components/PyqIndexer";
import type { PyqIndexMap, PyqQuestion } from "@/types/pyq";

export const dynamic = "force-dynamic";

async function loadData(): Promise<{ questions: PyqQuestion[]; index: PyqIndexMap }> {
  const qPath = path.join(process.cwd(), "data", "questions.json");
  const idxPath = path.join(process.cwd(), "data", "index.json");

  let questions: PyqQuestion[] = [];
  try {
    questions = JSON.parse(await fs.readFile(qPath, "utf-8")) as PyqQuestion[];
  } catch {
    questions = [];
  }

  let index: PyqIndexMap = {};
  try {
    index = JSON.parse(await fs.readFile(idxPath, "utf-8")) as PyqIndexMap;
  } catch {
    index = {};
  }

  return { questions, index };
}

export default async function HomePage() {
  const { questions, index } = await loadData();
  return <PyqIndexer questions={questions} initialIndex={index} />;
}
