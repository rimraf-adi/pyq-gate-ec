"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Keyboard,
  LayoutList,
  Maximize2,
  Play,
  Search,
  Tag,
} from "lucide-react";
import { LatexRenderer } from "./LatexRenderer";
import type { Difficulty, PyqIndexMap, PyqQuestion } from "@/types/pyq";

interface PyqIndexerProps {
  questions: PyqQuestion[];
  initialIndex: PyqIndexMap;
}

const DIFF_META: Record<
  Difficulty,
  { label: string; badge: string; activeBtn: string; idleBtn: string }
> = {
  easy: {
    label: "Easy",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-300",
    activeBtn: "bg-emerald-600 text-white border-emerald-600 shadow-sm",
    idleBtn: "bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50",
  },
  medium: {
    label: "Medium",
    badge: "bg-amber-100 text-amber-800 border-amber-300",
    activeBtn: "bg-amber-500 text-white border-amber-500 shadow-sm",
    idleBtn: "bg-white text-amber-700 border-amber-200 hover:bg-amber-50",
  },
  difficult: {
    label: "Difficult",
    badge: "bg-rose-100 text-rose-800 border-rose-300",
    activeBtn: "bg-rose-600 text-white border-rose-600 shadow-sm",
    idleBtn: "bg-white text-rose-700 border-rose-200 hover:bg-rose-50",
  },
};

export function PyqIndexer({ questions, initialIndex }: PyqIndexerProps) {
  const [indexMap, setIndexMap] = useState<PyqIndexMap>(initialIndex);
  const [hasPickedScope, setHasPickedScope] = useState(false);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("all");
  const [chapter, setChapter] = useState("all");
  const [topic, setTopic] = useState("all");
  const [year, setYear] = useState("all");
  const [qType, setQType] = useState("all");
  const [diffFilter, setDiffFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"list" | "focus">("list");
  const [focusIdx, setFocusIdx] = useState(0);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [editingNoteUid, setEditingNoteUid] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  const subjects = useMemo(
    () => Array.from(new Set(questions.map((q) => q.subject))).sort(),
    [questions]
  );

  const chapters = useMemo(() => {
    const base = subject === "all" ? questions : questions.filter((q) => q.subject === subject);
    return Array.from(new Set(base.map((q) => q.chapter))).sort();
  }, [questions, subject]);

  const topics = useMemo(() => {
    const base = questions.filter(
      (q) =>
        (subject === "all" || q.subject === subject) &&
        (chapter === "all" || q.chapter === chapter)
    );
    const set = new Set<string>();
    for (const q of base) {
      for (const t of q.topics ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [questions, subject, chapter]);

  const years = useMemo(
    () => Array.from(new Set(questions.map((q) => q.year))).sort((a, b) => b - a),
    [questions]
  );

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (subject !== "all" && q.subject !== subject) return false;
      if (chapter !== "all" && q.chapter !== chapter) return false;
      if (topic !== "all" && !(q.topics ?? []).includes(topic)) return false;
      if (year !== "all" && String(q.year) !== year) return false;
      if (qType !== "all" && q.type !== qType) return false;

      const entry = indexMap[q.uid];
      if (diffFilter === "unindexed" && entry?.difficulty) return false;
      if (diffFilter === "bookmarked" && !entry?.bookmarked) return false;
      if (
        (diffFilter === "easy" || diffFilter === "medium" || diffFilter === "difficult") &&
        entry?.difficulty !== diffFilter
      ) {
        return false;
      }

      if (qLower) {
        const hay = `${q.id} ${q.chapter} ${(q.topics ?? []).join(" ")} ${q.question_latex} ${
          entry?.note ?? ""
        }`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [questions, subject, chapter, topic, year, qType, diffFilter, search, indexMap]);

  const stats = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let difficult = 0;
    let bookmarked = 0;
    for (const q of questions) {
      const e = indexMap[q.uid];
      if (e?.difficulty === "easy") easy++;
      else if (e?.difficulty === "medium") medium++;
      else if (e?.difficulty === "difficult") difficult++;
      if (e?.bookmarked) bookmarked++;
    }
    const indexed = easy + medium + difficult;
    return {
      total: questions.length,
      indexed,
      unindexed: questions.length - indexed,
      easy,
      medium,
      difficult,
      bookmarked,
    };
  }, [questions, indexMap]);

  useEffect(() => {
    if (focusIdx >= filtered.length) {
      setFocusIdx(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, focusIdx]);

  const saveEntry = useCallback(
    async (
      uid: string,
      patch: { difficulty?: Difficulty | null; note?: string; bookmarked?: boolean }
    ) => {
      setSavingUid(uid);
      setIndexMap((prev) => {
        const cur = prev[uid] ?? { updatedAt: new Date().toISOString() };
        const next = {
          ...cur,
          ...(patch.difficulty === null
            ? { difficulty: undefined }
            : patch.difficulty !== undefined
            ? { difficulty: patch.difficulty }
            : {}),
          ...(patch.note !== undefined ? { note: patch.note } : {}),
          ...(patch.bookmarked !== undefined ? { bookmarked: patch.bookmarked } : {}),
          updatedAt: new Date().toISOString(),
        };
        const copy = { ...prev };
        if (!next.difficulty && !next.note && !next.bookmarked) {
          delete copy[uid];
        } else {
          copy[uid] = next;
        }
        return copy;
      });

      try {
        await fetch("/api/index", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uid, ...patch }),
        });
      } finally {
        setSavingUid(null);
      }
    },
    []
  );

  // Keyboard shortcuts in Focus mode
  useEffect(() => {
    if (viewMode !== "focus" || filtered.length === 0) return;
    const activeQ = filtered[focusIdx];
    if (!activeQ) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "1") {
        void saveEntry(activeQ.uid, { difficulty: "easy" });
        if (autoAdvance && focusIdx < filtered.length - 1) setFocusIdx((i) => i + 1);
      } else if (e.key === "2") {
        void saveEntry(activeQ.uid, { difficulty: "medium" });
        if (autoAdvance && focusIdx < filtered.length - 1) setFocusIdx((i) => i + 1);
      } else if (e.key === "3") {
        void saveEntry(activeQ.uid, { difficulty: "difficult" });
        if (autoAdvance && focusIdx < filtered.length - 1) setFocusIdx((i) => i + 1);
      } else if (e.key === "0") {
        void saveEntry(activeQ.uid, { difficulty: null });
      } else if (e.key.toLowerCase() === "b") {
        const cur = Boolean(indexMap[activeQ.uid]?.bookmarked);
        void saveEntry(activeQ.uid, { bookmarked: !cur });
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "j") {
        setFocusIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "k") {
        setFocusIdx((i) => Math.max(0, i - 1));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [viewMode, filtered, focusIdx, autoAdvance, indexMap, saveEntry]);

  const renderCard = (q: PyqQuestion) => {
    const entry = indexMap[q.uid];
    const diff = entry?.difficulty;
    const isEditingNote = editingNoteUid === q.uid;

    return (
      <article
        key={q.uid}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-900 px-2.5 py-1 font-mono text-xs font-semibold text-white">
              {q.id}
            </span>
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
              {q.chapter}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
              {q.year} · {q.type}
              {q.marks ? ` · ${q.marks}` : ""}
            </span>
            {diff && (
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${DIFF_META[diff].badge}`}
              >
                {DIFF_META[diff].label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {(["easy", "medium", "difficult"] as Difficulty[]).map((level) => {
              const active = diff === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() =>
                    void saveEntry(q.uid, { difficulty: active ? null : level })
                  }
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    active ? DIFF_META[level].activeBtn : DIFF_META[level].idleBtn
                  }`}
                >
                  {DIFF_META[level].label}
                </button>
              );
            })}
            <button
              type="button"
              title="Bookmark"
              onClick={() =>
                void saveEntry(q.uid, { bookmarked: !entry?.bookmarked })
              }
              className={`ml-1 cursor-pointer rounded-lg border p-1.5 transition ${
                entry?.bookmarked
                  ? "border-amber-300 bg-amber-50 text-amber-600"
                  : "border-slate-200 bg-white text-slate-400 hover:text-slate-700"
              }`}
            >
              <Bookmark className="h-4 w-4" fill={entry?.bookmarked ? "currentColor" : "none"} />
            </button>
          </div>
        </div>

        {/* Topicwise Tags */}
        {q.topics && q.topics.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 text-slate-400" />
            {q.topics.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic((cur) => (cur === t ? "all" : t))}
                className={`cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                  topic === t
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        {/* Question Stem */}
        <div className="text-[15px] text-slate-800">
          <LatexRenderer content={q.question_latex} />
        </div>

        {/* Stem Diagrams */}
        {q.diagrams && q.diagrams.length > 0 && (
          <div className="my-3 flex flex-wrap gap-4">
            {q.diagrams.map((src) => (
              <div
                key={src}
                className="overflow-hidden rounded-lg border border-slate-200 bg-white p-2"
              >
                <img
                  src={src}
                  alt={`${q.id} diagram`}
                  className="max-h-64 w-auto object-contain"
                />
              </div>
            ))}
          </div>
        )}

        {/* Options */}
        {q.options && q.options.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {q.options.map((opt) => (
              <div
                key={opt.label}
                className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-sm"
              >
                <span className="mt-0.5 font-semibold text-slate-700">{opt.label}.</span>
                <div className="min-w-0 flex-1">
                  {opt.text && <LatexRenderer content={opt.text} />}
                  {opt.diagram && (
                    <img
                      src={opt.diagram}
                      alt={`${q.id} option ${opt.label}`}
                      className="mt-1 max-h-40 w-auto rounded border border-slate-200 bg-white p-1"
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Note */}
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
          {isEditingNote ? (
            <div className="flex w-full items-center gap-2">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Add trick, formula, or mistake note..."
                className="flex-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void saveEntry(q.uid, { note: noteDraft.trim() });
                    setEditingNoteUid(null);
                  } else if (e.key === "Escape") {
                    setEditingNoteUid(null);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => {
                  void saveEntry(q.uid, { note: noteDraft.trim() });
                  setEditingNoteUid(null);
                }}
                className="cursor-pointer rounded-md bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-700"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingNoteUid(null)}
                className="cursor-pointer rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingNoteUid(q.uid);
                  setNoteDraft(entry?.note ?? "");
                }}
                className="cursor-pointer text-left text-slate-500 hover:text-indigo-600"
              >
                {entry?.note ? (
                  <span>
                    <strong className="text-slate-700">Note:</strong> {entry.note}
                  </span>
                ) : (
                  "+ Add note"
                )}
              </button>
              <span className="text-[11px] text-slate-400">
                {savingUid === q.uid ? "Saving..." : `p.${q.page}`}
              </span>
            </>
          )}
        </div>
      </article>
    );
  };

  const pct = stats.total > 0 ? Math.round((stats.indexed / stats.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Header */}
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            GATE EC PYQ Difficulty Indexer
          </h1>
          <p className="text-sm text-slate-600">
            LaTeX-parsed PYQs with cropped diagrams, topicwise tags, and manual Easy / Medium / Difficult indexing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {hasPickedScope && (
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "list"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" />
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("focus")}
                className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === "focus"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Focus Triage
              </button>
            </div>
          )}
          <Link
            href="/test"
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <Play className="h-3.5 w-3.5" />
            Test Solver
          </Link>
          <a
            href="/api/export"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
        </div>
      </header>

      {/* Progress & Stats */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-800">
            <CheckCircle2 className="h-4 w-4 text-indigo-600" />
            Indexed {stats.indexed} / {stats.total} ({pct}%)
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-medium">
            <span className="text-emerald-700">Easy: {stats.easy}</span>
            <span className="text-amber-700">Medium: {stats.medium}</span>
            <span className="text-rose-700">Difficult: {stats.difficult}</span>
            <span className="text-slate-500">Unindexed: {stats.unindexed}</span>
            <span className="text-indigo-600">Bookmarked: {stats.bookmarked}</span>
          </div>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="flex h-full">
            <div
              className="bg-emerald-500 transition-all"
              style={{ width: `${(stats.easy / Math.max(1, stats.total)) * 100}%` }}
            />
            <div
              className="bg-amber-400 transition-all"
              style={{ width: `${(stats.medium / Math.max(1, stats.total)) * 100}%` }}
            />
            <div
              className="bg-rose-500 transition-all"
              style={{ width: `${(stats.difficult / Math.max(1, stats.total)) * 100}%` }}
            />
          </div>
        </div>
      </section>

      {!hasPickedScope ? (
        <section className="space-y-6">
          {/* Minimal Subject Cards */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Choose a Subject
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSubject("all");
                  setChapter("all");
                  setTopic("all");
                  setDiffFilter("all");
                  setHasPickedScope(true);
                }}
                className="cursor-pointer text-xs font-semibold text-indigo-600 hover:underline"
              >
                Browse all {questions.length} questions →
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s) => {
                const sqs = questions.filter((q) => q.subject === s);
                const sIndexed = sqs.filter((q) => indexMap[q.uid]?.difficulty).length;
                const sPct = sqs.length ? Math.round((sIndexed / sqs.length) * 100) : 0;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSubject(s);
                      setChapter("all");
                      setTopic("all");
                      setHasPickedScope(true);
                    }}
                    className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-indigo-300 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                        {s}
                      </h3>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                        {sqs.length}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                      <span>{sIndexed} indexed</span>
                      <span>{sPct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-indigo-500 transition-all"
                        style={{ width: `${sPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chapters */}
          <div>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Or Jump Directly to a Chapter
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {chapters.map((c) => {
                const cqs = questions.filter((q) => q.chapter === c);
                const cIndexed = cqs.filter((q) => indexMap[q.uid]?.difficulty).length;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setSubject(cqs[0]?.subject ?? "all");
                      setChapter(c);
                      setTopic("all");
                      setHasPickedScope(true);
                    }}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-left text-sm transition hover:border-indigo-300 hover:bg-indigo-50/30"
                  >
                    <span className="font-medium text-slate-800">{c}</span>
                    <span className="text-xs text-slate-500">
                      {cIndexed}/{cqs.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Topic Tags */}
          <div>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Or Pick a Topic Tag ({topics.length})
            </h2>
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-4">
              {topics.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setSubject("all");
                    setChapter("all");
                    setTopic(t);
                    setHasPickedScope(true);
                  }}
                  className="cursor-pointer rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 transition hover:bg-indigo-600 hover:text-white"
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setHasPickedScope(false);
                setSubject("all");
                setChapter("all");
                setTopic("all");
                setDiffFilter("all");
                setSearch("");
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              All Subjects & Topics
            </button>
            <span className="text-xs text-slate-500">
              Showing <strong className="text-slate-800">{filtered.length}</strong> questions
            </span>
          </div>

      {/* Filters */}
      <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Filter className="h-3.5 w-3.5" />
          Filters ({filtered.length} matching)
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, LaTeX, topic, or note..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pr-3 pl-8 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setChapter("all");
              setTopic("all");
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={chapter}
            onChange={(e) => {
              setChapter(e.target.value);
              setTopic("all");
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="all">All Chapters</option>
            {chapters.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="all">All Topic Tags</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
            >
              <option value="all">Year</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
            <select
              value={qType}
              onChange={(e) => setQType(e.target.value)}
              className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
            >
              <option value="all">Type</option>
              <option value="MCQ">MCQ</option>
              <option value="MSQ">MSQ</option>
              <option value="NAT">NAT</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {[
            ["all", "All"],
            ["unindexed", "Unindexed"],
            ["easy", "Easy"],
            ["medium", "Medium"],
            ["difficult", "Difficult"],
            ["bookmarked", "Bookmarked"],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setDiffFilter(val)}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                diffFilter === val
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Main Content */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
          No questions match the current filters.
        </div>
      ) : viewMode === "focus" ? (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <Keyboard className="h-4 w-4 text-slate-400" />
              <span>
                Shortcuts: <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">1</kbd> Easy ·{" "}
                <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">2</kbd> Medium ·{" "}
                <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">3</kbd> Difficult ·{" "}
                <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">B</kbd> Bookmark ·{" "}
                <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">←/→</kbd> Nav
              </span>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={autoAdvance}
                  onChange={(e) => setAutoAdvance(e.target.checked)}
                />
                Auto-advance
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={focusIdx === 0}
                  onClick={() => setFocusIdx((i) => Math.max(0, i - 1))}
                  className="cursor-pointer rounded border border-slate-200 p-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 font-mono font-semibold text-slate-800">
                  {focusIdx + 1} / {filtered.length}
                </span>
                <button
                  type="button"
                  disabled={focusIdx >= filtered.length - 1}
                  onClick={() => setFocusIdx((i) => Math.min(filtered.length - 1, i + 1))}
                  className="cursor-pointer rounded border border-slate-200 p-1 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
          {renderCard(filtered[focusIdx])}
        </div>
      ) : (
        <div className="space-y-4">{filtered.map(renderCard)}</div>
      )}
        </>
      )}
    </div>
  );
}
