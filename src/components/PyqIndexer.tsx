"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  LayoutList,
  Maximize2,
  Play,
  Search,
  Tag,
} from "lucide-react";
import { LatexRenderer } from "./LatexRenderer";
import { ProfileSwitcher } from "./ProfileSwitcher";
import ScientificCalculator from "./ScientificCalculator";
import type { Difficulty, ProfilesState, PyqIndexMap, PyqQuestion } from "@/types/pyq";

interface PyqIndexerProps {
  questions: PyqQuestion[];
  initialIndex: PyqIndexMap;
  initialProfilesState: ProfilesState;
}

const DIFF_META: Record<
  Difficulty,
  { label: string; badge: string; activeBtn: string; idleBtn: string }
> = {
  easy: {
    label: "Easy",
    badge: "bg-neutral-100 text-black border-neutral-400",
    activeBtn: "bg-black text-white border-black",
    idleBtn: "bg-white text-neutral-700 border-neutral-300 hover:border-black hover:text-black",
  },
  medium: {
    label: "Medium",
    badge: "bg-neutral-100 text-black border-neutral-400",
    activeBtn: "bg-black text-white border-black",
    idleBtn: "bg-white text-neutral-700 border-neutral-300 hover:border-black hover:text-black",
  },
  difficult: {
    label: "Difficult",
    badge: "bg-black text-white border-black",
    activeBtn: "bg-black text-white border-black",
    idleBtn: "bg-white text-neutral-700 border-neutral-300 hover:border-black hover:text-black",
  },
};

export function PyqIndexer({ questions, initialIndex, initialProfilesState }: PyqIndexerProps) {
  const [profilesState, setProfilesState] = useState<ProfilesState>(initialProfilesState);
  const [indexMap, setIndexMap] = useState<PyqIndexMap>(initialIndex);

  const handleProfileChange = async (next: ProfilesState) => {
    setProfilesState(next);
    const res = await fetch(`/api/index?profileId=${encodeURIComponent(next.activeProfileId)}`);
    if (res.ok) {
      setIndexMap((await res.json()) as PyqIndexMap);
    }
  };
  const [stage, setStage] = useState<"landing" | "explore" | "questions">("landing");
  const [sourceTab, setSourceTab] = useState<"pyq" | "made-easy">("pyq");
  const [topicQuery, setTopicQuery] = useState("");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("all");
  const [chapter, setChapter] = useState("all");
  const [topic, setTopic] = useState("all");
  const [year, setYear] = useState("all");
  const [qType, setQType] = useState("all");
  const [diffFilter, setDiffFilter] = useState("all");
  const [sortBy, setSortBy] = useState<
    "default" | "year_desc" | "year_asc" | "chapter_asc" | "diff_asc" | "marks_asc" | "unsolved_first" | "custom_chapters"
  >("default");
  const [groupBy, setGroupBy] = useState<"none" | "chapter" | "year" | "difficulty" | "type">("none");
  const [customChapterOrder, setCustomChapterOrder] = useState<string[]>([]);
  const [showSeqEditor, setShowSeqEditor] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "focus">("list");
  const [focusIdx, setFocusIdx] = useState(0);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [savingUid, setSavingUid] = useState<string | null>(null);
  const [editingNoteUid, setEditingNoteUid] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({});
  const [calcOpen, setCalcOpen] = useState(false);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [checkedFeedback, setCheckedFeedback] = useState<
    Record<string, { correct: boolean | null; submitted: string }>
  >({});
  const [hydrated, setHydrated] = useState(false);

  // Hydrate navigation/filter state from URL query params & profile localStorage on mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const st = params.get("stage");
      if (st === "explore" || st === "questions" || st === "landing") setStage(st);
      const src = params.get("source");
      if (src === "pyq" || src === "made-easy") setSourceTab(src);
      const subj = params.get("subject");
      if (subj) setSubject(subj);
      const chap = params.get("chapter");
      if (chap) setChapter(chap);
      const top = params.get("topic");
      if (top) setTopic(top);
      const yr = params.get("year");
      if (yr) setYear(yr);
      const qt = params.get("type");
      if (qt) setQType(qt);
      const df = params.get("diff");
      if (df) setDiffFilter(df);
      const sb = params.get("sort");
      if (
        sb === "default" ||
        sb === "year_desc" ||
        sb === "year_asc" ||
        sb === "chapter_asc" ||
        sb === "diff_asc" ||
        sb === "marks_asc" ||
        sb === "unsolved_first" ||
        sb === "custom_chapters"
      ) {
        setSortBy(sb);
      }
      const gb = params.get("group");
      if (gb === "none" || gb === "chapter" || gb === "year" || gb === "difficulty" || gb === "type") {
        setGroupBy(gb);
      }
      const vm = params.get("view");
      if (vm === "list" || vm === "focus") setViewMode(vm);
      const idx = parseInt(params.get("idx") || "", 10);
      if (!Number.isNaN(idx) && idx >= 0) setFocusIdx(idx);
      const qStr = params.get("q");
      if (qStr) setSearch(qStr);
      const tqStr = params.get("tq");
      if (tqStr) setTopicQuery(tqStr);

      const pid = profilesState.activeProfileId || "default";
      const savedOrder = localStorage.getItem(`gate_ec_chapter_order_${pid}`);
      if (savedOrder) setCustomChapterOrder(JSON.parse(savedOrder));
      const savedDrafts = localStorage.getItem(`gate_ec_draft_answers_${pid}`);
      if (savedDrafts) setDraftAnswers(JSON.parse(savedDrafts));
      const savedFeedback = localStorage.getItem(`gate_ec_checked_feedback_${pid}`);
      if (savedFeedback) setCheckedFeedback(JSON.parse(savedFeedback));
    } catch {
      // ignore storage/URL parse errors
    } finally {
      setHydrated(true);
    }
  }, [profilesState.activeProfileId]);

  // Sync navigation/filter state to URL so refresh preserves exact view
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams();
    if (stage !== "landing") params.set("stage", stage);
    if (sourceTab !== "pyq") params.set("source", sourceTab);
    if (subject !== "all") params.set("subject", subject);
    if (chapter !== "all") params.set("chapter", chapter);
    if (topic !== "all") params.set("topic", topic);
    if (year !== "all") params.set("year", year);
    if (qType !== "all") params.set("type", qType);
    if (diffFilter !== "all") params.set("diff", diffFilter);
    if (sortBy !== "default") params.set("sort", sortBy);
    if (groupBy !== "none") params.set("group", groupBy);
    if (viewMode !== "list") params.set("view", viewMode);
    if (viewMode === "focus" && focusIdx > 0) params.set("idx", String(focusIdx));
    if (search) params.set("q", search);
    if (topicQuery) params.set("tq", topicQuery);
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [
    hydrated,
    stage,
    sourceTab,
    subject,
    chapter,
    topic,
    year,
    qType,
    diffFilter,
    sortBy,
    groupBy,
    viewMode,
    focusIdx,
    search,
    topicQuery,
  ]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const pid = profilesState.activeProfileId || "default";
      localStorage.setItem(`gate_ec_chapter_order_${pid}`, JSON.stringify(customChapterOrder));
      localStorage.setItem(`gate_ec_draft_answers_${pid}`, JSON.stringify(draftAnswers));
      localStorage.setItem(`gate_ec_checked_feedback_${pid}`, JSON.stringify(checkedFeedback));
    } catch {
      // ignore quota errors
    }
  }, [hydrated, profilesState.activeProfileId, customChapterOrder, draftAnswers, checkedFeedback]);

  const scopedBySource = useMemo(
    () => questions.filter((q) => (q.source ?? "pyq") === sourceTab),
    [questions, sourceTab]
  );

  const subjects = useMemo(
    () => Array.from(new Set(scopedBySource.map((q) => q.subject))).sort(),
    [scopedBySource]
  );

  const chapters = useMemo(() => {
    const base =
      subject === "all" ? scopedBySource : scopedBySource.filter((q) => q.subject === subject);
    return Array.from(new Set(base.map((q) => q.chapter))).sort();
  }, [scopedBySource, subject]);

  const topics = useMemo(() => {
    const base = scopedBySource.filter(
      (q) =>
        (subject === "all" || q.subject === subject) &&
        (chapter === "all" || q.chapter === chapter)
    );
    const set = new Set<string>();
    for (const q of base) {
      for (const t of q.topics ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [scopedBySource, subject, chapter]);

  const years = useMemo(
    () => Array.from(new Set(scopedBySource.map((q) => q.year))).sort((a, b) => b - a),
    [scopedBySource]
  );

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    const list = scopedBySource.filter((q) => {
      if (subject !== "all" && q.subject !== subject) return false;
      if (chapter !== "all" && q.chapter !== chapter) return false;
      if (topic !== "all" && !(q.topics ?? []).includes(topic)) return false;
      if (year !== "all" && String(q.year) !== year) return false;
      if (qType !== "all" && q.type !== qType) return false;

      const entry = indexMap[q.uid];
      if (diffFilter === "unindexed" && entry?.difficulty) return false;
      if (diffFilter === "bookmarked" && !entry?.bookmarked) return false;
      if (diffFilter === "solved" && !entry?.solved) return false;
      if (diffFilter === "unsolved" && entry?.solved) return false;
      if (diffFilter === "has_note" && !entry?.note?.trim()) return false;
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

    if (sortBy === "default") return list;

    const diffRank = (uid: string) => {
      const d = indexMap[uid]?.difficulty;
      if (d === "easy") return 0;
      if (d === "medium") return 1;
      if (d === "difficult") return 2;
      return 3;
    };
    const chapRank = new Map(customChapterOrder.map((c, i) => [c, i]));

    return [...list].sort((a, b) => {
      if (sortBy === "year_desc") return b.year - a.year || a.id.localeCompare(b.id);
      if (sortBy === "year_asc") return a.year - b.year || a.id.localeCompare(b.id);
      if (sortBy === "chapter_asc") return a.chapter.localeCompare(b.chapter) || b.year - a.year;
      if (sortBy === "diff_asc") return diffRank(a.uid) - diffRank(b.uid) || b.year - a.year;
      if (sortBy === "marks_asc") {
        const ma = parseInt(a.marks || "1", 10) || 1;
        const mb = parseInt(b.marks || "1", 10) || 1;
        return ma - mb || b.year - a.year;
      }
      if (sortBy === "unsolved_first") {
        const sa = indexMap[a.uid]?.solved ? 1 : 0;
        const sb = indexMap[b.uid]?.solved ? 1 : 0;
        return sa - sb || b.year - a.year;
      }
      if (sortBy === "custom_chapters") {
        const ra = chapRank.get(a.chapter) ?? 9999;
        const rb = chapRank.get(b.chapter) ?? 9999;
        return ra - rb || b.year - a.year;
      }
      return 0;
    });
  }, [
    scopedBySource,
    subject,
    chapter,
    topic,
    year,
    qType,
    diffFilter,
    search,
    indexMap,
    sortBy,
    customChapterOrder,
  ]);

  const grouped = useMemo(() => {
    if (groupBy === "none") return null;
    const map = new Map<string, PyqQuestion[]>();
    for (const q of filtered) {
      let key = "";
      if (groupBy === "chapter") key = q.chapter || "Uncategorized";
      else if (groupBy === "year") key = String(q.year);
      else if (groupBy === "type") key = q.type;
      else if (groupBy === "difficulty") {
        const d = indexMap[q.uid]?.difficulty;
        key = d ? d.charAt(0).toUpperCase() + d.slice(1) : "Unindexed";
      }
      const arr = map.get(key);
      if (arr) arr.push(q);
      else map.set(key, [q]);
    }
    return Array.from(map.entries());
  }, [filtered, groupBy, indexMap]);

  const activeSequenceChapters = useMemo(() => {
    const avail = Array.from(new Set(filtered.map((q) => q.chapter)));
    const ordered = customChapterOrder.filter((c) => avail.includes(c));
    for (const c of avail) {
      if (!ordered.includes(c)) ordered.push(c);
    }
    return ordered;
  }, [filtered, customChapterOrder]);

  const moveChapter = (chap: string, dir: -1 | 1) => {
    const list = [...activeSequenceChapters];
    const idx = list.indexOf(chap);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;
    [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
    setCustomChapterOrder(list);
    setSortBy("custom_chapters");
  };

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
      patch: {
        difficulty?: Difficulty | null;
        note?: string;
        bookmarked?: boolean;
        solved?: boolean;
        solvedCorrect?: boolean;
      }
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
          ...(patch.solved !== undefined ? { solved: patch.solved } : {}),
          ...(patch.solvedCorrect !== undefined ? { solvedCorrect: patch.solvedCorrect } : {}),
          updatedAt: new Date().toISOString(),
        };
        const copy = { ...prev };
        if (!next.difficulty && !next.note && !next.bookmarked && !next.solved) {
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
          body: JSON.stringify({ uid, profileId: profilesState.activeProfileId, ...patch }),
        });
      } finally {
        setSavingUid(null);
      }
    },
    [profilesState.activeProfileId]
  );

  const checkCardAnswer = (q: PyqQuestion) => {
    const userAns = (draftAnswers[q.uid] ?? "").trim();
    if (!userAns) return;
    let isCorrect: boolean | null = null;
    if (q.answer && q.answer.trim()) {
      const keyAns = q.answer.trim();
      if (q.type === "MCQ") {
        isCorrect = userAns.toUpperCase() === keyAns.toUpperCase();
      } else if (q.type === "MSQ") {
        const u = userAns.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(",");
        const k = keyAns.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(",");
        isCorrect = u === k;
      } else {
        const uNum = Number(userAns);
        if (Number.isFinite(uNum)) {
          const parts = keyAns.split(/\s*(?:\bor\b|;|\/)\s*/i);
          isCorrect = parts.some((part) => {
            const rangeMatch = part.match(/^\s*(-?\d+(?:\.\d+)?)\s*(?:to|:|-)\s*(-?\d+(?:\.\d+)?)\s*$/i);
            if (rangeMatch) {
              const lo = Number(rangeMatch[1]);
              const hi = Number(rangeMatch[2]);
              return uNum >= Math.min(lo, hi) - 1e-9 && uNum <= Math.max(lo, hi) + 1e-9;
            }
            const kNum = Number(part.trim());
            return Number.isFinite(kNum) && Math.abs(uNum - kNum) <= 0.02 * Math.max(1, Math.abs(kNum));
          });
        } else {
          isCorrect = userAns === keyAns;
        }
      }
    }
    setCheckedFeedback((prev) => ({
      ...prev,
      [q.uid]: { correct: isCorrect, submitted: userAns },
    }));
    setOpenSolutions((prev) => ({ ...prev, [q.uid]: true }));
    void saveEntry(q.uid, {
      solved: true,
      ...(isCorrect !== null ? { solvedCorrect: isCorrect } : {}),
    });
  };

  useEffect(() => {
    if (stage !== "questions" || viewMode !== "focus" || filtered.length === 0) return;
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
  }, [stage, viewMode, filtered, focusIdx, autoAdvance, indexMap, saveEntry]);

  const pct = stats.total > 0 ? Math.round((stats.indexed / stats.total) * 100) : 0;

  if (stage === "landing") {
    return (
      <div className="flex min-h-screen flex-col justify-between bg-white text-black">
        <nav className="mx-auto flex w-full max-w-6xl items-center justify-between border-b border-neutral-200 px-6 py-4">
          <div className="flex items-center gap-2 font-mono text-xs font-bold tracking-widest uppercase">
            <span className="bg-black px-2 py-0.5 text-white">EC</span>
            <span className="text-black">GATE ARCHIVE &amp; TEST LAB</span>
          </div>
          <div className="flex items-center gap-5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setStage("explore")}
              className="cursor-pointer text-neutral-600 transition hover:text-black"
            >
              Archive
            </button>
            <Link href="/test" className="text-neutral-600 transition hover:text-black">
              Test Lab
            </Link>
            <Link href="/indexed" className="text-neutral-600 transition hover:text-black">
              Indexed ({stats.indexed})
            </Link>
            <Link href="/notes" className="text-neutral-600 transition hover:text-black">
              Short Notes
            </Link>
            <ProfileSwitcher
              profilesState={profilesState}
              onProfileChange={(next) => void handleProfileChange(next)}
            />
          </div>
        </nav>

        <main className="mx-auto w-full max-w-5xl px-6 py-16 sm:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-4xl font-bold tracking-tight text-black sm:text-6xl sm:leading-[1.05]">
              Every GATE EC problem.
              <span className="mt-1 block font-normal text-neutral-400">
                One focused workspace.
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-neutral-600 sm:text-base">
              Solve {stats.total.toLocaleString()} GATE EC past questions and test-series problems
              with crisp LaTeX, original circuit diagrams, granular topic tags, and full 3-hour
              exam simulations.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setStage("explore")}
                className="flex cursor-pointer items-center gap-2 border border-black bg-black px-7 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
              >
                Explore Archive
                <ChevronRight className="h-4 w-4" />
              </button>
              <Link
                href="/test"
                className="flex items-center gap-2 border border-black bg-white px-7 py-3 text-sm font-semibold text-black transition hover:bg-neutral-100"
              >
                <Play className="h-4 w-4" />
                Open Test Lab
              </Link>
            </div>
          </div>

          {/* Metrics Strip */}
          <div className="mx-auto mt-16 grid max-w-3xl grid-cols-3 divide-x divide-neutral-200 border border-neutral-200 bg-white">
            <div className="px-5 py-5 text-center">
              <div className="font-mono text-2xl font-bold tracking-tight text-black sm:text-3xl">
                {stats.total.toLocaleString()}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-neutral-500">
                Problems Loaded
              </div>
            </div>
            <div className="px-5 py-5 text-center">
              <div className="font-mono text-2xl font-bold tracking-tight text-black sm:text-3xl">
                {subjects.length}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-neutral-500">
                Domains
              </div>
            </div>
            <div className="px-5 py-5 text-center">
              <div className="font-mono text-2xl font-bold tracking-tight text-black sm:text-3xl">
                {stats.indexed}
              </div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-neutral-500">
                Tagged ({pct}%)
              </div>
            </div>
          </div>

          {/* 3-Pillar Editorial Grid */}
          <div className="mx-auto mt-10 grid max-w-4xl grid-cols-1 divide-y divide-neutral-200 border border-neutral-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-6">
              <div className="font-mono text-[11px] font-bold tracking-widest text-neutral-400">
                01 / CURATE
              </div>
              <h2 className="mt-2 text-sm font-bold text-black">Difficulty Triage</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                Tag any problem Easy, Medium, or Difficult, attach formula notes, and reveal
                step-by-step solutions on demand.
              </p>
            </div>
            <div className="p-6">
              <div className="font-mono text-[11px] font-bold tracking-widest text-neutral-400">
                02 / SIMULATE
              </div>
              <h2 className="mt-2 text-sm font-bold text-black">Exam &amp; Practice Modes</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                Attempt 180-minute year-wise GATE papers, 96 Made Easy tests, or custom drills on
                wrong and unattempted questions.
              </p>
            </div>
            <div className="p-6">
              <div className="font-mono text-[11px] font-bold tracking-widest text-neutral-400">
                03 / PERSIST
              </div>
              <h2 className="mt-2 text-sm font-bold text-black">Isolated Profiles</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                Switch or create profiles anytime. Every tag, note, and test attempt is saved
                directly to your git repository.
              </p>
            </div>
          </div>
        </main>

        <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-neutral-200 px-6 py-4 font-mono text-[11px] text-neutral-400">
          <span>GATE EC // ARCHIVE &amp; TEST LAB</span>
          <span>
            SYNC:{" "}
            {profilesState.activeProfileId === "default"
              ? "data/index.json"
              : `data/profiles/${profilesState.activeProfileId}/index.json`}
          </span>
        </footer>
      </div>
    );
  }

  const renderCard = (q: PyqQuestion) => {
    const entry = indexMap[q.uid];
    const diff = entry?.difficulty;
    const isEditingNote = editingNoteUid === q.uid;

    return (
      <article key={q.uid} className="border border-neutral-200 bg-white p-5 transition hover:border-black">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-black px-2 py-0.5 font-mono text-xs font-bold text-white">
              {q.id}
            </span>
            <span className="border border-neutral-300 px-2 py-0.5 text-xs font-medium text-neutral-800">
              {q.chapter}
            </span>
            <span className="font-mono text-xs text-neutral-500">
              {q.year} · {q.type}
              {q.marks ? ` · ${q.marks}` : ""}
            </span>
            {diff && (
              <span className={`border px-2 py-0.5 text-xs font-semibold ${DIFF_META[diff].badge}`}>
                {DIFF_META[diff].label}
              </span>
            )}
            {entry?.solved && (
              <span className="border border-black bg-black px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                SOLVED ✓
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
                  onClick={() => void saveEntry(q.uid, { difficulty: active ? null : level })}
                  className={`cursor-pointer border px-2.5 py-1 text-xs font-semibold transition ${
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
              onClick={() => void saveEntry(q.uid, { bookmarked: !entry?.bookmarked })}
              className={`ml-1 cursor-pointer border p-1.5 transition ${
                entry?.bookmarked
                  ? "border-black bg-black text-white"
                  : "border-neutral-300 bg-white text-neutral-500 hover:border-black hover:text-black"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" fill={entry?.bookmarked ? "currentColor" : "none"} />
            </button>
          </div>
        </div>

        {q.topics && q.topics.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 text-neutral-400" />
            {q.topics.map((t, idx) => (
              <button
                key={`${t}-${idx}`}
                type="button"
                onClick={() => {
                  setTopic((cur) => (cur === t ? "all" : t));
                  setStage("questions");
                }}
                className={`cursor-pointer border px-2 py-0.5 text-xs transition ${
                  topic === t
                    ? "border-black bg-black text-white"
                    : "border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-black"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <div className="text-[15px] text-black">
          <LatexRenderer content={q.question_latex} />
        </div>

        {q.diagrams && q.diagrams.length > 0 && (
          <div className="my-3 flex flex-wrap gap-4">
            {q.diagrams.map((src, idx) => (
              <div key={`${src}-${idx}`} className="border border-neutral-200 bg-white p-2">
                <img src={src} alt={`${q.id} diagram`} className="max-h-64 w-auto object-contain" />
              </div>
            ))}
          </div>
        )}

        {(q.options && q.options.length > 0) || q.type === "MCQ" || q.type === "MSQ" ? (
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(q.options && q.options.length > 0
              ? q.options
              : (["A", "B", "C", "D"] as const).map((label) => ({ label, text: "", diagram: null }))
            ).map((opt, idx) => {
              const curVal = draftAnswers[q.uid] ?? "";
              const isSelected =
                q.type === "MSQ"
                  ? curVal.split(",").map((x) => x.trim()).includes(opt.label)
                  : curVal === opt.label;
              return (
                <button
                  key={`${opt.label}-${idx}`}
                  type="button"
                  onClick={() => {
                    if (q.type === "MSQ") {
                      const set = new Set(curVal.split(",").map((x) => x.trim()).filter(Boolean));
                      if (set.has(opt.label)) set.delete(opt.label);
                      else set.add(opt.label);
                      setDraftAnswers((prev) => ({
                        ...prev,
                        [q.uid]: Array.from(set).sort().join(","),
                      }));
                    } else {
                      setDraftAnswers((prev) => ({
                        ...prev,
                        [q.uid]: isSelected ? "" : opt.label,
                      }));
                    }
                  }}
                  className={`flex cursor-pointer items-start gap-2 border px-3 py-2 text-left text-sm transition ${
                    isSelected
                      ? "border-black bg-neutral-100 ring-1 ring-black"
                      : "border-neutral-200 bg-neutral-50/50 hover:border-black"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center font-mono text-xs font-bold ${
                      isSelected ? "bg-black text-white" : "text-black"
                    }`}
                  >
                    {opt.label}.
                  </span>
                  <div className="min-w-0 flex-1">
                    {opt.text && <LatexRenderer content={opt.text} />}
                    {opt.diagram && (
                      <img
                        src={opt.diagram}
                        alt={`${q.id} option ${opt.label}`}
                        className="mt-1 max-h-40 w-auto border border-neutral-200 bg-white p-1"
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={draftAnswers[q.uid] ?? ""}
              onChange={(e) =>
                setDraftAnswers((prev) => ({ ...prev, [q.uid]: e.target.value }))
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") checkCardAnswer(q);
              }}
              placeholder="Enter numerical answer (NAT)..."
              className="w-56 border border-neutral-300 bg-white px-3 py-1.5 font-mono text-xs text-black focus:border-black focus:outline-none"
            />
          </div>
        )}

        {/* Solve Controls & Instant Feedback */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!(draftAnswers[q.uid] ?? "").trim()}
            onClick={() => checkCardAnswer(q)}
            className="cursor-pointer bg-black px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-30"
          >
            Check Answer
          </button>
          {checkedFeedback[q.uid] && (
            <span className="border border-black bg-neutral-50 px-2.5 py-1 font-mono text-xs font-bold text-black">
              {checkedFeedback[q.uid].correct === true
                ? "CORRECT ✓"
                : checkedFeedback[q.uid].correct === false
                ? `INCORRECT ✗ (ANS: ${q.answer})`
                : "MARKED SOLVED ✓"}
            </span>
          )}
        </div>

        {entry?.note && !isEditingNote && (
          <div className="mt-3 border border-neutral-300 bg-neutral-50 px-3 py-2 text-xs">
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
                className="cursor-pointer font-mono text-[11px] font-semibold text-black underline underline-offset-2 hover:text-neutral-600"
              >
                Edit Hint
              </button>
            </div>
            <div className="whitespace-pre-wrap text-neutral-900">
              <LatexRenderer content={entry.note} />
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-xs text-neutral-500">
          {isEditingNote ? (
            <div className="flex w-full flex-col gap-2">
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a personal hint, trick, or formula reminder for revision (supports $LaTeX$)..."
                className="w-full border border-neutral-400 px-2.5 py-1.5 text-xs text-black focus:border-black focus:outline-none"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    void saveEntry(q.uid, { note: noteDraft.trim() });
                    setEditingNoteUid(null);
                  } else if (e.key === "Escape") {
                    setEditingNoteUid(null);
                  }
                }}
              />
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-neutral-400">
                  Ctrl/Cmd + Enter to save · Esc to cancel
                </span>
                <div className="flex items-center gap-2">
                  {entry?.note && (
                    <button
                      type="button"
                      onClick={() => {
                        void saveEntry(q.uid, { note: "" });
                        setEditingNoteUid(null);
                      }}
                      className="cursor-pointer px-2 py-1 text-neutral-500 hover:text-black"
                    >
                      Clear
                    </button>
                  )}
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
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingNoteUid(q.uid);
                  setNoteDraft(entry?.note ?? "");
                }}
                className="cursor-pointer border border-neutral-200 px-2.5 py-1 font-mono text-[11px] text-neutral-700 transition hover:border-black hover:text-black"
              >
                {entry?.note ? "Update Hint / Note" : "+ Add Revision Hint / Note"}
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setOpenSolutions((prev) => ({ ...prev, [q.uid]: !prev[q.uid] }))
                  }
                  className={`cursor-pointer border px-2.5 py-1 text-xs font-semibold transition ${
                    openSolutions[q.uid]
                      ? "border-black bg-black text-white"
                      : "border-neutral-300 bg-white text-black hover:border-black"
                  }`}
                >
                  {openSolutions[q.uid] ? "Hide Solution" : "Show Solution"}
                </button>
                <span className="font-mono text-[11px] text-neutral-400">
                  {savingUid === q.uid ? "Saving..." : `p.${q.page}`}
                </span>
              </div>
            </>
          )}
        </div>

        {openSolutions[q.uid] && (
          <div className="mt-3 border border-neutral-300 bg-neutral-50 p-4 text-sm text-black">
            <div className="mb-2 flex items-center justify-between border-b border-neutral-200 pb-1.5 font-mono text-xs font-bold">
              <span>SOLUTION</span>
              {q.answer && <span>ANS: {q.answer}</span>}
            </div>
            {q.solution_latex ? (
              <LatexRenderer content={q.solution_latex} />
            ) : (
              <p className="font-mono text-xs text-neutral-500">
                Solution not yet parsed for this question.
              </p>
            )}
            {q.solution_diagrams && q.solution_diagrams.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-3">
                {q.solution_diagrams.map((src, idx) => (
                  <img
                    key={`${src}-${idx}`}
                    src={src}
                    alt={`${q.id} solution diagram`}
                    className="max-h-64 border border-neutral-200 bg-white p-2"
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
        <div>
          <button
            type="button"
            onClick={() => setStage("landing")}
            className="flex cursor-pointer items-center gap-2 font-mono text-sm font-bold tracking-widest uppercase text-black hover:opacity-75"
          >
            <span className="bg-black px-1.5 py-0.5 text-white">EC</span>
            <span>GATE ARCHIVE</span>
          </button>
          <p className="mt-1 font-mono text-xs text-neutral-500">
            Tagged {stats.indexed}/{stats.total} ({pct}%) · Easy {stats.easy} · Medium {stats.medium} · Difficult {stats.difficult}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {stage === "questions" && (
            <>
              <button
                type="button"
                onClick={() => setCalcOpen((o) => !o)}
                className={`flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition ${
                  calcOpen
                    ? "border-black bg-black text-white"
                    : "border-neutral-300 bg-white text-black hover:border-black"
                }`}
              >
                <Calculator className="h-3.5 w-3.5" />
                Calculator
              </button>
              <div className="flex border border-neutral-300 bg-white">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                    viewMode === "list" ? "bg-black text-white" : "text-neutral-600 hover:text-black"
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                  List
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("focus")}
                  className={`flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                    viewMode === "focus" ? "bg-black text-white" : "text-neutral-600 hover:text-black"
                  }`}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Focus
                </button>
              </div>
            </>
          )}
          <Link
            href="/test"
            className="flex items-center gap-1.5 bg-black px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800"
          >
            <Play className="h-3.5 w-3.5" />
            Test Series
          </Link>
          <Link
            href="/indexed"
            className="border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black"
          >
            Indexed ({stats.indexed})
          </Link>
          <Link
            href="/notes"
            className="border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black"
          >
            Short Notes
          </Link>
          <ProfileSwitcher
            profilesState={profilesState}
            onProfileChange={(next) => void handleProfileChange(next)}
          />
        </div>
      </header>

      {stage === "explore" ? (
        <section className="space-y-8">
          {/* Separate PYQ Index vs Made Easy Index */}
          <div className="grid grid-cols-2 border border-neutral-300 bg-white">
            <button
              type="button"
              onClick={() => {
                setSourceTab("pyq");
                setSubject("all");
                setChapter("all");
                setTopic("all");
              }}
              className={`cursor-pointer py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition ${
                sourceTab === "pyq"
                  ? "bg-black text-white"
                  : "bg-white text-neutral-600 hover:text-black"
              }`}
            >
              GATE PYQs ({questions.filter((q) => (q.source ?? "pyq") === "pyq").length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceTab("made-easy");
                setSubject("all");
                setChapter("all");
                setTopic("all");
              }}
              className={`cursor-pointer border-l border-neutral-300 py-2.5 font-mono text-xs font-bold uppercase tracking-wider transition ${
                sourceTab === "made-easy"
                  ? "bg-black text-white"
                  : "bg-white text-neutral-600 hover:text-black"
              }`}
            >
              Made Easy ({questions.filter((q) => q.source === "made-easy").length})
            </button>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
                Subjects
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSubject("all");
                  setChapter("all");
                  setTopic("all");
                  setDiffFilter("all");
                  setStage("questions");
                }}
                className="cursor-pointer text-xs font-semibold text-black underline underline-offset-4"
              >
                Browse all {scopedBySource.length} questions →
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((s) => {
                const sqs = scopedBySource.filter((q) => q.subject === s);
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
                      setStage("questions");
                    }}
                    className="cursor-pointer border border-neutral-200 bg-white p-5 text-left transition hover:border-black"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-black">{s}</h3>
                      <span className="border border-neutral-200 px-2 py-0.5 font-mono text-xs font-semibold text-black">
                        {sqs.length}
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between font-mono text-xs text-neutral-500">
                      <span>{sIndexed} indexed</span>
                      <span>{sPct}%</span>
                    </div>
                    <div className="mt-1.5 h-1 w-full bg-neutral-100">
                      <div className="h-full bg-black transition-all" style={{ width: `${sPct}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="mb-3 font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
              Chapters
            </h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {chapters.map((c) => {
                const cqs = scopedBySource.filter((q) => q.chapter === c);
                const cIndexed = cqs.filter((q) => indexMap[q.uid]?.difficulty).length;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setSubject(cqs[0]?.subject ?? "all");
                      setChapter(c);
                      setTopic("all");
                      setStage("questions");
                    }}
                    className="flex cursor-pointer items-center justify-between border border-neutral-200 bg-white px-4 py-3 text-left text-sm transition hover:border-black"
                  >
                    <span className="font-medium text-black">{c}</span>
                    <span className="font-mono text-xs text-neutral-500">
                      {cIndexed}/{cqs.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
                Topic Tags ({topics.length})
              </h2>
              <input
                type="text"
                value={topicQuery}
                onChange={(e) => setTopicQuery(e.target.value)}
                placeholder="Filter topic tags..."
                className="w-56 border border-neutral-300 bg-white px-3 py-1 text-xs text-black focus:border-black focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 border border-neutral-200 bg-white p-4">
              {topics
                .filter(
                  (t) =>
                    !topicQuery.trim() || t.toLowerCase().includes(topicQuery.trim().toLowerCase())
                )
                .slice(0, 60)
                .map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setSubject("all");
                      setChapter("all");
                      setTopic(t);
                      setStage("questions");
                    }}
                    className="cursor-pointer border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-medium text-neutral-800 transition hover:border-black hover:bg-black hover:text-white"
                  >
                    {t}
                  </button>
                ))}
              {!topicQuery.trim() && topics.length > 60 && (
                <span className="px-2 py-1 font-mono text-xs text-neutral-400">
                  +{topics.length - 60} more (type to filter)
                </span>
              )}
            </div>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setStage("explore");
                setSubject("all");
                setChapter("all");
                setTopic("all");
                setDiffFilter("all");
                setSearch("");
              }}
              className="flex cursor-pointer items-center gap-1.5 border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              All Subjects & Topics
            </button>
            <span className="font-mono text-xs text-neutral-500">
              {filtered.length} matching
            </span>
          </div>

          <section className="mb-5 border border-neutral-200 bg-white p-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <div className="relative lg:col-span-2">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-neutral-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ID, LaTeX, topic, or note..."
                  className="w-full border border-neutral-300 py-1.5 pr-3 pl-8 text-sm focus:border-black focus:outline-none"
                />
              </div>

              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setChapter("all");
                  setTopic("all");
                }}
                className="border border-neutral-300 bg-white px-2.5 py-1.5 text-sm"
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
                className="border border-neutral-300 bg-white px-2.5 py-1.5 text-sm"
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
                className="border border-neutral-300 bg-white px-2.5 py-1.5 text-sm"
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
                  className="w-1/2 border border-neutral-300 bg-white px-2 py-1.5 text-sm"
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
                  className="w-1/2 border border-neutral-300 bg-white px-2 py-1.5 text-sm"
                >
                  <option value="all">Type</option>
                  <option value="MCQ">MCQ</option>
                  <option value="MSQ">MSQ</option>
                  <option value="NAT">NAT</option>
                </select>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  ["all", "All"],
                  ["unindexed", "Unindexed"],
                  ["easy", "Easy"],
                  ["medium", "Medium"],
                  ["difficult", "Difficult"],
                  ["solved", "Solved"],
                  ["unsolved", "Unsolved"],
                  ["has_note", "With Hint"],
                  ["bookmarked", "Bookmarked"],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDiffFilter(val)}
                    className={`cursor-pointer border px-3 py-1 text-xs font-semibold transition ${
                      diffFilter === val
                        ? "border-black bg-black text-white"
                        : "border-neutral-200 bg-white text-neutral-600 hover:border-black hover:text-black"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Sequence & Group Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | "default"
                        | "year_desc"
                        | "year_asc"
                        | "chapter_asc"
                        | "diff_asc"
                        | "marks_asc"
                        | "unsolved_first"
                        | "custom_chapters"
                    )
                  }
                  className="border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-black"
                >
                  <option value="default">Sequence: Default</option>
                  <option value="year_desc">Sequence: Year (New → Old)</option>
                  <option value="year_asc">Sequence: Year (Old → New)</option>
                  <option value="chapter_asc">Sequence: Topic (A → Z)</option>
                  <option value="diff_asc">Sequence: Easy → Difficult</option>
                  <option value="marks_asc">Sequence: Marks (1M → 2M)</option>
                  <option value="unsolved_first">Sequence: Unsolved First</option>
                  <option value="custom_chapters">Sequence: Custom Topic Order</option>
                </select>

                <select
                  value={groupBy}
                  onChange={(e) =>
                    setGroupBy(
                      e.target.value as "none" | "chapter" | "year" | "difficulty" | "type"
                    )
                  }
                  className="border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-black"
                >
                  <option value="none">Group: Flat List</option>
                  <option value="chapter">Group: By Chapter</option>
                  <option value="year">Group: By Year</option>
                  <option value="difficulty">Group: By Difficulty</option>
                  <option value="type">Group: By Type (MCQ/MSQ/NAT)</option>
                </select>

                <button
                  type="button"
                  onClick={() => setShowSeqEditor((s) => !s)}
                  className={`cursor-pointer border px-2.5 py-1 text-xs font-semibold transition ${
                    showSeqEditor
                      ? "border-black bg-black text-white"
                      : "border-neutral-300 bg-white text-black hover:border-black"
                  }`}
                >
                  Custom Order
                </button>
              </div>
            </div>

            {showSeqEditor && (
              <div className="mt-3 border-t border-neutral-200 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Reorder Topics / Chapters (use ↑ / ↓)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSeqEditor(false)}
                    className="cursor-pointer font-mono text-[11px] text-neutral-500 underline hover:text-black"
                  >
                    Done
                  </button>
                </div>
                <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {activeSequenceChapters.map((c, idx) => (
                    <div
                      key={c}
                      className="flex items-center justify-between border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs"
                    >
                      <span className="truncate font-medium text-black">
                        {idx + 1}. {c}
                      </span>
                      <div className="ml-2 flex shrink-0 gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveChapter(c, -1)}
                          className="cursor-pointer border border-neutral-300 bg-white px-1.5 py-0.5 font-mono text-[11px] disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeSequenceChapters.length - 1}
                          onClick={() => moveChapter(c, 1)}
                          className="cursor-pointer border border-neutral-300 bg-white px-1.5 py-0.5 font-mono text-[11px] disabled:opacity-30"
                        >
                          ↓
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {filtered.length === 0 ? (
            <div className="border border-dashed border-neutral-300 bg-white p-12 text-center text-sm text-neutral-500">
              No questions match the current filters.
            </div>
          ) : viewMode === "focus" ? (
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border border-neutral-200 bg-white px-4 py-2.5 text-xs text-neutral-600">
                <div className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4 text-neutral-500" />
                  <span>
                    <kbd className="border border-neutral-300 px-1.5 py-0.5 font-mono">1</kbd> Easy ·{" "}
                    <kbd className="border border-neutral-300 px-1.5 py-0.5 font-mono">2</kbd> Medium ·{" "}
                    <kbd className="border border-neutral-300 px-1.5 py-0.5 font-mono">3</kbd> Difficult ·{" "}
                    <kbd className="border border-neutral-300 px-1.5 py-0.5 font-mono">B</kbd> Bookmark ·{" "}
                    <kbd className="border border-neutral-300 px-1.5 py-0.5 font-mono">←/→</kbd> Nav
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
                      className="cursor-pointer border border-neutral-300 p-1 disabled:opacity-30"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="px-2 font-mono font-semibold text-black">
                      {focusIdx + 1}/{filtered.length}
                    </span>
                    <button
                      type="button"
                      disabled={focusIdx >= filtered.length - 1}
                      onClick={() => setFocusIdx((i) => Math.min(filtered.length - 1, i + 1))}
                      className="cursor-pointer border border-neutral-300 p-1 disabled:opacity-30"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
              {renderCard(filtered[focusIdx])}
            </div>
          ) : grouped ? (
            <div className="space-y-8">
              {grouped.map(([groupName, groupQs]) => {
                const solvedInGrp = groupQs.filter((q) => indexMap[q.uid]?.solved).length;
                return (
                  <section key={groupName}>
                    <div className="mb-3 flex items-center justify-between border-b border-black pb-1.5">
                      <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-black">
                        {groupName}
                      </h3>
                      <span className="font-mono text-xs text-neutral-500">
                        {solvedInGrp}/{groupQs.length} solved
                      </span>
                    </div>
                    <div className="space-y-4">{groupQs.map(renderCard)}</div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">{filtered.map(renderCard)}</div>
          )}
        </>
      )}
      <ScientificCalculator open={calcOpen} onClose={() => setCalcOpen(false)} />
    </div>
  );
}
