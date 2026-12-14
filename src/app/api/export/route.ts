import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { readProfileIndex, readProfilesState } from "@/lib/profiles";
import type { PyqQuestion } from "@/types/pyq";

function csvEscape(v: string): string {
  if (/[",\n]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

export async function GET(req: NextRequest) {
  const qPath = path.join(process.cwd(), "data", "questions.json");
  const questions = JSON.parse(await fs.readFile(qPath, "utf-8")) as PyqQuestion[];
  const state = await readProfilesState();
  const profileId = req.nextUrl.searchParams.get("profileId") || state.activeProfileId;
  const index = await readProfileIndex(profileId);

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
      "Content-Disposition": `attachment; filename="gate-ec-${profileId}-index.csv"`,
    },
  });
}
