import fs from "fs/promises";
import path from "path";
import { ShortNotes, type NoteSubject } from "@/components/ShortNotes";

export const dynamic = "force-dynamic";

async function loadNotes(): Promise<NoteSubject[]> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), "data", "notes.json"), "utf-8");
    return JSON.parse(raw) as NoteSubject[];
  } catch {
    return [];
  }
}

export default async function NotesPage() {
  const notes = await loadNotes();
  return <ShortNotes notes={notes} />;
}
