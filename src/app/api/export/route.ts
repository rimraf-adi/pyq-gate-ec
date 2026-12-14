import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import type { PyqIndexMap, PyqQuestion } from "@/types/pyq";

function csvEscape(v: string): string {
  if (/[",\n]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

export async function GET() {
  const qPath = path.join(process.cwd(), "data", "questions.json");
  const idxPath = path.join(process.cwd(), "data", "index.json");

  const questions = JSON.parse(await fs.readFile(qPath, "utf-8")) as PyqQuestion[];
  let index: PyqIndexMap = {};
  try {
    index = JSON.parse(await fs.readFile(idxPath, "utf-8")) as PyqIndexMap;
  } catch {
    index = {};
  }

  const header = ["uid", "id", "subject", "chapter", "topics", "year", "type", "marks", "difficulty", "bookmarked", "note"];
  const rows = [header.join(",")];

  for (const q of questions) {
    const entry = index[q.uid];
    rows.push(
      [
        q.uid,
        q.id,
        q.subject,
        q.chapter,
        (q.topics ?? []).join("; "),
        String(q.year),
        q.type,
        q.marks ?? "",
        entry?.difficulty ?? "",
        entry?.bookmarked ? "yes" : "",
        entry?.note ?? "",
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  return new NextResponse(rows.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="gate-ec-pyq-index.csv"',
    },
  });
}
