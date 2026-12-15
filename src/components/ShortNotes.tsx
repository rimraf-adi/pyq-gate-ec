"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Search } from "lucide-react";
import { LatexRenderer } from "./LatexRenderer";

export interface NoteSection {
  heading: string;
  content_latex: string;
  diagrams: string[];
}

export interface NoteChapter {
  id: string;
  title: string;
  sections: NoteSection[];
}

export interface NoteSubject {
  slug: string;
  subject: string;
  chapters: NoteChapter[];
}

interface ShortNotesProps {
  notes: NoteSubject[];
}

export function ShortNotes({ notes }: ShortNotesProps) {
  const [activeSlug, setActiveSlug] = useState<string>(notes[0]?.slug ?? "");
  const [activeChapId, setActiveChapId] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const s = params.get("subject") || localStorage.getItem("gate_ec_notes_slug");
      if (s && notes.some((n) => n.slug === s)) setActiveSlug(s);
      const c = params.get("chap") || localStorage.getItem("gate_ec_notes_chap");
      if (c) setActiveChapId(c);
      const q = params.get("q");
      if (q) setQuery(q);
    } catch {
      // ignore
    } finally {
      setHydrated(true);
    }
  }, [notes]);

  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    if (activeSlug) params.set("subject", activeSlug);
    if (activeChapId !== "all") params.set("chap", activeChapId);
    if (query) params.set("q", query);
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
    try {
      localStorage.setItem("gate_ec_notes_slug", activeSlug);
      localStorage.setItem("gate_ec_notes_chap", activeChapId);
    } catch {
      // ignore
    }
  }, [hydrated, activeSlug, activeChapId, query]);

  const activeSubject = useMemo(
    () => notes.find((n) => n.slug === activeSlug) ?? notes[0],
    [notes, activeSlug]
  );

  const filteredChapters = useMemo(() => {
    if (!activeSubject) return [];
    const q = query.trim().toLowerCase();
    return activeSubject.chapters
      .filter((c) => activeChapId === "all" || c.id === activeChapId)
      .map((c) => ({
        ...c,
        sections: c.sections.filter((s) => {
          if (!q) return true;
          return (
            s.heading.toLowerCase().includes(q) ||
            s.content_latex.toLowerCase().includes(q)
          );
        }),
      }))
      .filter((c) => c.sections.length > 0);
  }, [activeSubject, activeChapId, query]);

  return (
    <div className="min-h-screen bg-white text-black">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-b border-neutral-200 px-6 py-4">
        <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-widest uppercase">
          <Link href="/" className="flex items-center gap-2 hover:opacity-75">
            <span className="bg-black px-2 py-0.5 text-white">EC</span>
            <span>SHORT NOTES</span>
          </Link>
        </div>
        <div className="flex items-center gap-4 text-xs font-semibold">
          <Link href="/" className="text-neutral-600 hover:text-black">
            PYQ Archive
          </Link>
          <Link href="/test" className="text-neutral-600 hover:text-black">
            Test Lab
          </Link>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 px-6 py-6 lg:grid-cols-4">
        {/* Left Sidebar: Subjects & Chapters */}
        <aside className="space-y-5 lg:col-span-1">
          <div>
            <div className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              Subjects ({notes.length})
            </div>
            <div className="space-y-1">
              {notes.map((n) => {
                const active = n.slug === activeSubject?.slug;
                return (
                  <button
                    key={n.slug}
                    type="button"
                    onClick={() => {
                      setActiveSlug(n.slug);
                      setActiveChapId("all");
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between border px-3 py-2 text-left text-xs font-semibold transition ${
                      active
                        ? "border-black bg-black text-white"
                        : "border-neutral-200 bg-white text-black hover:border-black"
                    }`}
                  >
                    <span className="truncate">{n.subject}</span>
                    <span className="ml-2 font-mono text-[10px] opacity-70">
                      {n.chapters.reduce((a, c) => a + c.sections.length, 0)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeSubject && activeSubject.chapters.length > 1 && (
            <div>
              <div className="mb-2 font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                Chapters
              </div>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setActiveChapId("all")}
                  className={`w-full cursor-pointer border px-3 py-1.5 text-left text-xs ${
                    activeChapId === "all"
                      ? "border-black bg-neutral-100 font-bold text-black"
                      : "border-neutral-200 text-neutral-600 hover:border-black"
                  }`}
                >
                  All Chapters
                </button>
                {activeSubject.chapters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveChapId(c.id)}
                    className={`w-full cursor-pointer truncate border px-3 py-1.5 text-left text-xs ${
                      activeChapId === c.id
                        ? "border-black bg-neutral-100 font-bold text-black"
                        : "border-neutral-200 text-neutral-600 hover:border-black"
                    }`}
                  >
                    {c.id}. {c.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Main Notes Content */}
        <main className="space-y-6 lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-4">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-black" />
              <h1 className="text-lg font-bold text-black">
                {activeSubject?.subject ?? "Short Notes"}
              </h1>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-neutral-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search formulas or topics..."
                className="w-full border border-neutral-300 py-1.5 pr-3 pl-8 text-xs text-black focus:border-black focus:outline-none"
              />
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <div className="border border-dashed border-neutral-300 p-12 text-center text-xs text-neutral-500">
              No matching short notes found.
            </div>
          ) : (
            filteredChapters.map((chap) => (
              <section key={chap.id} className="space-y-4">
                <h2 className="border-b border-black pb-1.5 font-mono text-xs font-bold uppercase tracking-wider text-black">
                  {chap.id}. {chap.title}
                </h2>
                {chap.sections.map((sec, idx) => (
                  <article
                    key={`${chap.id}-${idx}`}
                    className="border border-neutral-200 bg-white p-5"
                  >
                    <h3 className="mb-3 text-sm font-bold text-black">
                      <LatexRenderer content={sec.heading} />
                    </h3>
                    {sec.content_latex && (
                      <div className="text-sm leading-relaxed text-neutral-800">
                        <LatexRenderer content={sec.content_latex} />
                      </div>
                    )}
                    {sec.diagrams && sec.diagrams.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-3">
                        {sec.diagrams.map((src, dIdx) => (
                          <img
                            key={`${src}-${dIdx}`}
                            src={src}
                            alt={`${sec.heading} diagram`}
                            className="max-h-72 border border-neutral-200 bg-white p-1.5 grayscale contrast-125"
                          />
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </section>
            ))
          )}
        </main>
      </div>
    </div>
  );
}
