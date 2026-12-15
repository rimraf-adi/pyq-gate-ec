"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, Calculator, ChevronDown, ChevronUp, Search } from "lucide-react";
import type {
  Difficulty,
  IndexEntry,
  ProfilesState,
  PyqIndexMap,
  PyqQuestion,
} from "@/types/pyq";
import { LatexRenderer } from "./LatexRenderer";
import { ProfileSwitcher } from "./ProfileSwitcher";
import ScientificCalculator from "./ScientificCalculator";

interface IndexedPyqsViewProps {
  questions: PyqQuestion[];
  initialIndex: PyqIndexMap;
  initialProfilesState: ProfilesState;
}

type FilterMode =
  | "all"
  | "easy"
  | "medium"
  | "difficult"
  | "bookmarked"
  | "solved"
  | "has_note";

export function IndexedPyqsView({
  questions,
  initialIndex,
  initialProfilesState,
}: IndexedPyqsViewProps) {
  const [profilesState, setProfilesState] = useState<ProfilesState>(initialProfilesState);
  const [indexMap, setIndexMap] = useState<PyqIndexMap>(initialIndex);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [subject, setSubject] = useState("all");
  const [groupBy, setGroupBy] = useState<"none" | "subject" | "difficulty" | "year">("none");
  const [search, setSearch] = useState("");
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({});
  const [editingNoteUid, setEditingNoteUid] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [calcOpen, setCalcOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const f = params.get("filter") as FilterMode | null;
      if (f && ["all", "easy", "medium", "difficult", "bookmarked", "solved", "has_note"].includes(f)) {
        setFilter(f);
      }
      const s = params.get("subject");
      if (s) setSubject(s);
      const g = params.get("group");
      if (g === "none" || g === "subject" || g === "difficulty" || g === "year") setGroupBy(g);
      const q = params.get("q");
      if (q) setSearch(q);
    } catch {
      // ignore
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    if (filter !== "all") params.set("filter", filter);
    if (subject !== "all") params.set("subject", subject);
    if (groupBy !== "none") params.set("group", groupBy);
    if (search) params.set("q", search);
    const qs = params.toString();
    window.history.replaceState(
      null,
      "",
      qs ? `${window.location.pathname}?${qs}` : window.location.pathname
    );
  }, [hydrated, filter, subject, groupBy, search]);

  const handleProfileChange = async (next: ProfilesState) => {
    setProfilesState(next);
    const res = await fetch(`/api/index?profileId=${encodeURIComponent(next.activeProfileId)}`);
    if (res.ok) {
      setIndexMap((await res.json()) as PyqIndexMap);
    }
  };

  const saveEntry = async (uid: string, patch: Partial<IndexEntry>) => {
    const prev = indexMap[uid] ?? {};
    const merged: IndexEntry = {
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    setIndexMap((m) => ({ ...m, [uid]: merged }));
    setSavingUid(uid);
    try {
      const res = await fetch(
        `/api/index?profileId=${encodeURIComponent(profilesState.activeProfileId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uid, ...patch }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { entry: IndexEntry };
        setIndexMap((m) => ({ ...m, [uid]: data.entry }));
      }
    } finally {
      setSavingUid(null);
    }
  };

  const isIndexedEntry = (e?: IndexEntry) =>
    Boolean(e && (e.difficulty || e.bookmarked || e.solved || (e.note && e.note.trim())));

  const allIndexed = useMemo(
    () => questions.filter((q) => isIndexedEntry(indexMap[q.uid])),
    [questions, indexMap]
  );

  const counts = useMemo(() => {
    let easy = 0,
      medium = 0,
      difficult = 0,
      bookmarked = 0,
      solved = 0,
      hasNote = 0;
    for (const q of allIndexed) {
      const e = indexMap[q.uid];
      if (!e) continue;
      if (e.difficulty === "easy") easy++;
      if (e.difficulty === "medium") medium++;
      if (e.difficulty === "difficult") difficult++;
      if (e.bookmarked) bookmarked++;
      if (e.solved) solved++;
      if (e.note && e.note.trim()) hasNote++;
    }
    return { total: allIndexed.length, easy, medium, difficult, bookmarked, solved, hasNote };
  }, [allIndexed, indexMap]);

  const subjects = useMemo(
    () => Array.from(new Set(allIndexed.map((q) => q.subject))).sort(),
    [allIndexed]
  );

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return allIndexed.filter((q) => {
      const e = indexMap[q.uid];
      if (!e) return false;
      if (subject !== "all" && q.subject !== subject) return false;
      if (filter === "easy" && e.difficulty !== "easy") return false;
      if (filter === "medium" && e.difficulty !== "medium") return false;
      if (filter === "difficult" && e.difficulty !== "difficult") return false;
      if (filter === "bookmarked" && !e.bookmarked) return false;
      if (filter === "solved" && !e.solved) return false;
      if (filter === "has_note" && !e.note?.trim()) return false;
      if (qLower) {
        const hay = `${q.id} ${q.subject} ${q.chapter} ${(q.topics ?? []).join(" ")} ${
          q.question_latex
        } ${e.note ?? ""}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [allIndexed, indexMap, subject, filter, search]);

  const grouped = useMemo(() => {
    if (groupBy === "none") return [["All Indexed Questions", filtered]] as Array<[string, PyqQuestion[]]>;
    const map = new Map<string, PyqQuestion[]>();
    for (const q of filtered) {
      let key = "";
      if (groupBy === "subject") key = q.subject;
      else if (groupBy === "year") key = String(q.year);
      else if (groupBy === "difficulty") {
        const d = indexMap[q.uid]?.difficulty;
        key = d ? d.charAt(0).toUpperCase() + d.slice(1) : "Untagged Difficulty";
      }
      const arr = map.get(key);
      if (arr) arr.push(q);
      else map.set(key, [q]);
    }
    return Array.from(map.entries());
  }, [filtered, groupBy, indexMap]);

  return (
    <div className="min-h-screen bg-white text-black">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 items-center justify-center bg-black font-mono text-xs font-bold text-white">
                EC
              </span>
              <span className="font-mono text-xs font-bold uppercase tracking-[0.18em]">
                Indexed PYQs
              </span>
            </Link>
            <nav className="flex items-center gap-4 text-xs font-medium text-neutral-500">
              <Link href="/" className="hover:text-black">
                Archive
              </Link>
              <span className="border-b border-black pb-0.5 font-semibold text-black">
                Indexed ({counts.total})
              </span>
              <Link href="/notes" className="hover:text-black">
                Short Notes
              </Link>
              <Link href="/test" className="hover:text-black">
                Test Lab
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCalcOpen((v) => !v)}
              className="flex cursor-pointer items-center gap-1.5 border border-neutral-300 px-3 py-1.5 font-mono text-xs font-medium text-black transition hover:border-black"
            >
              <Calculator className="h-3.5 w-3.5" />
              Calculator
            </button>
            <ProfileSwitcher profilesState={profilesState} onProfileChange={handleProfileChange} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-400">
              Personal Revision Index
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">
              Your Indexed &amp; Annotated PYQs
            </h1>
          </div>
          <div className="flex flex-wrap gap-2 font-mono text-xs">
            <span className="border border-neutral-200 px-2.5 py-1">
              Total <strong>{counts.total}</strong>
            </span>
            <span className="border border-neutral-200 px-2.5 py-1">
              Easy <strong>{counts.easy}</strong>
            </span>
            <span className="border border-neutral-200 px-2.5 py-1">
              Medium <strong>{counts.medium}</strong>
            </span>
            <span className="border border-neutral-200 px-2.5 py-1">
              Difficult <strong>{counts.difficult}</strong>
            </span>
            <span className="border border-neutral-200 px-2.5 py-1">
              Solved <strong>{counts.solved}</strong>
            </span>
            <span className="border border-neutral-200 px-2.5 py-1">
              Hints <strong>{counts.hasNote}</strong>
            </span>
          </div>
        </div>

        <div className="mb-6 space-y-3 border border-neutral-200 bg-neutral-50/50 p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, question, or your revision hint..."
                className="w-full border border-neutral-300 bg-white py-1.5 pl-8 pr-3 text-xs text-black focus:border-black focus:outline-none"
              />
            </div>

            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="border border-neutral-300 bg-white px-2.5 py-1.5 text-xs focus:border-black focus:outline-none"
            >
              <option value="all">All Subjects ({counts.total})</option>
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={groupBy}
              onChange={(e) =>
                setGroupBy(e.target.value as "none" | "subject" | "difficulty" | "year")
              }
              className="border border-neutral-300 bg-white px-2.5 py-1.5 text-xs focus:border-black focus:outline-none"
            >
              <option value="none">Group: Flat List</option>
              <option value="subject">Group: By Subject</option>
              <option value="difficulty">Group: By Difficulty</option>
              <option value="year">Group: By Year</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["all", `All (${counts.total})`],
                ["easy", `Easy (${counts.easy})`],
                ["medium", `Medium (${counts.medium})`],
                ["difficult", `Difficult (${counts.difficult})`],
                ["bookmarked", `Bookmarked (${counts.bookmarked})`],
                ["solved", `Solved (${counts.solved})`],
                ["has_note", `With Hint (${counts.hasNote})`],
              ] as Array<[FilterMode, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`cursor-pointer border px-2.5 py-1 font-mono text-xs transition ${
                  filter === k
                    ? "border-black bg-black text-white"
                    : "border-neutral-300 bg-white text-neutral-700 hover:border-black"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="border border-neutral-200 p-12 text-center">
            <p className="text-sm font-medium text-neutral-700">
              No indexed questions match this filter yet.
            </p>
            <p className="mt-1 text-xs text-neutral-500">
              Tag questions as Easy / Medium / Difficult, bookmark them, solve them, or add a
              Revision Hint in the Archive to see them organized here.
            </p>
            <Link
              href="/?stage=explore"
              className="mt-4 inline-block border border-black bg-black px-4 py-2 font-mono text-xs font-semibold text-white"
            >
              Go to Archive
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(([groupTitle, items]) => (
              <section key={groupTitle} className="space-y-4">
                {groupBy !== "none" && (
                  <div className="flex items-center justify-between border-b border-black pb-1.5">
                    <h2 className="font-mono text-xs font-bold uppercase tracking-wider">
                      {groupTitle}
                    </h2>
                    <span className="font-mono text-xs text-neutral-500">{items.length} Qs</span>
                  </div>
                )}

                {items.map((q) => {
                  const entry = indexMap[q.uid];
                  const isSolOpen = Boolean(openSolutions[q.uid]);
                  const isEditing = editingNoteUid === q.uid;
                  return (
                    <article
                      key={q.uid}
                      className="border border-neutral-200 bg-white p-5 transition hover:border-neutral-400"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="bg-black px-2 py-0.5 font-mono text-xs font-bold text-white">
                            {q.id}
                          </span>
                          <span className="border border-neutral-300 px-2 py-0.5 text-xs font-medium">
                            {q.subject}
                          </span>
                          <span className="text-xs text-neutral-500">{q.chapter}</span>
                          <span className="font-mono text-xs text-neutral-400">
                            {q.year} · {q.type} · {q.marks}
                          </span>
                          {entry?.solved && (
                            <span className="bg-black px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                              SOLVED ✓
                            </span>
                          )}
                          {savingUid === q.uid && (
                            <span className="font-mono text-[11px] text-neutral-400">Saving...</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {(["easy", "medium", "difficult"] as Difficulty[]).map((d) => {
                            const active = entry?.difficulty === d;
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() =>
                                  void saveEntry(q.uid, { difficulty: active ? undefined : d })
                                }
                                className={`cursor-pointer border px-2 py-0.5 text-xs font-medium capitalize transition ${
                                  active
                                    ? "border-black bg-black text-white"
                                    : "border-neutral-300 bg-white text-neutral-700 hover:border-black"
                                }`}
                              >
                                {d}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() =>
                              void saveEntry(q.uid, { bookmarked: !entry?.bookmarked })
                            }
                            className={`cursor-pointer border p-1 transition ${
                              entry?.bookmarked
                                ? "border-black bg-black text-white"
                                : "border-neutral-300 text-neutral-500 hover:border-black hover:text-black"
                            }`}
                            title="Toggle Bookmark"
                          >
                            <Bookmark className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {entry?.note && !isEditing && (
                        <div className="mb-3 border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs">
                          <div className="mb-1 flex items-center justify-between">
                            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                              Revision Hint / Note
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteUid(q.uid);
                                setNoteDraft(entry.note ?? "");
                              }}
                              className="cursor-pointer font-mono text-[11px] font-semibold text-black underline underline-offset-2"
                            >
                              Edit Hint
                            </button>
                          </div>
                          <LatexRenderer content={entry.note} />
                        </div>
                      )}

                      {isEditing && (
                        <div className="mb-3 flex flex-col gap-2 border border-neutral-300 bg-neutral-50 p-3">
                          <textarea
                            rows={2}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="Write revision hint or formula reminder..."
                            className="w-full border border-neutral-400 bg-white px-2.5 py-1.5 text-xs text-black focus:border-black focus:outline-none"
                            autoFocus
                          />
                          <div className="flex justify-end gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => setEditingNoteUid(null)}
                              className="cursor-pointer px-2 py-1 text-neutral-500 hover:text-black"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void saveEntry(q.uid, { note: noteDraft.trim() });
                                setEditingNoteUid(null);
                              }}
                              className="cursor-pointer bg-black px-3 py-1 font-medium text-white"
                            >
                              Save Hint
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="text-[15px]">
                        <LatexRenderer content={q.question_latex} />
                      </div>

                      {q.diagrams && q.diagrams.length > 0 && (
                        <div className="my-3 flex flex-wrap gap-3">
                          {q.diagrams.map((src, idx) => (
                            <div key={`${src}-${idx}`} className="border border-neutral-200 p-2">
                              <img src={src} alt={`${q.id} diagram`} className="max-h-56 w-auto" />
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="mt-3 flex items-center justify-between border-t border-neutral-100 pt-2.5 text-xs">
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteUid(q.uid);
                              setNoteDraft(entry?.note ?? "");
                            }}
                            className="cursor-pointer border border-neutral-200 px-2.5 py-1 font-mono text-[11px] text-neutral-700 hover:border-black hover:text-black"
                          >
                            {entry?.note ? "Update Hint / Note" : "+ Add Revision Hint / Note"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenSolutions((prev) => ({ ...prev, [q.uid]: !prev[q.uid] }))
                          }
                          className="ml-auto flex cursor-pointer items-center gap-1 border border-neutral-300 px-2.5 py-1 font-mono text-xs font-semibold hover:border-black"
                        >
                          {isSolOpen ? (
                            <>
                              Hide Solution <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              Show Solution <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>

                      {isSolOpen && (
                        <div className="mt-3 border-t border-neutral-200 bg-neutral-50 p-4 text-sm">
                          {q.answer && (
                            <p className="mb-2 font-mono text-xs font-bold">ANS: {q.answer}</p>
                          )}
                          {q.solution_latex && <LatexRenderer content={q.solution_latex} />}
                          {q.solution_diagrams && q.solution_diagrams.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-3">
                              {q.solution_diagrams.map((src, idx) => (
                                <img
                                  key={`${src}-${idx}`}
                                  src={src}
                                  alt={`${q.id} solution diagram`}
                                  className="max-h-60 w-auto border border-neutral-200 bg-white p-1"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>
            ))}
          </div>
        )}
      </main>

      <ScientificCalculator open={calcOpen} onClose={() => setCalcOpen(false)} />
    </div>
  );
}
