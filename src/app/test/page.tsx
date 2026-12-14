import fs from "fs/promises";
import path from "path";
import { TestSolver } from "@/components/TestSolver";
import type { PyqIndexMap, PyqQuestion, TestAttempt } from "@/types/pyq";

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
  const [questions, initialIndex, initialAttempts] = await Promise.all([
    readJson<PyqQuestion[]>("data/questions.json", []),
    readJson<PyqIndexMap>("data/index.json", {}),
    readJson<TestAttempt[]>("data/attempts.json", []),
  ]);

  return (
    <TestSolver
      questions={questions}
      initialIndex={initialIndex}
      initialAttempts={initialAttempts}
    />
  );
}
