"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Flag,
  History,
  LayoutList,
  Play,
  RotateCcw,
  Trophy,
  XCircle,
} from "lucide-react";
import { LatexRenderer } from "./LatexRenderer";
import type {
  Difficulty,
  PyqIndexMap,
  PyqQuestion,
  QuestionAttempt,
  TestAttempt,
} from "@/types/pyq";

interface TestSolverProps {
  questions: PyqQuestion[];
  initialIndex: PyqIndexMap;
  initialAttempts: TestAttempt[];
}

type Phase = "setup" | "running" | "review";

function parseMarks(marks: string | null): number {
  if (!marks) return 1;
  const m = parseInt(marks, 10);
  return Number.isFinite(m) ? m : 1;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function gradeQuestion(q: PyqQuestion, resp: QuestionAttempt | undefined): number | null {
  if (!resp || !resp.response.trim()) return 0;
  // Auto-grade if answer key exists
  if (q.answer !== undefined && q.answer !== "") {
    const m = parseMarks(q.marks);
    const userAns = resp.response.trim();
    const keyAns = q.answer.trim();
    if (q.type === "MCQ") {
      return userAns.toUpperCase() === keyAns.toUpperCase() ? m : -(m / 3);
    }
    if (q.type === "MSQ") {
      const u = userAns.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(",");
      const k = keyAns.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean).sort().join(",");
      return u === k ? m : 0;
    }
    // NAT: exact or numeric tolerance
    const uNum = Number(userAns);
    const kNum = Number(keyAns);
    if (Number.isFinite(uNum) && Number.isFinite(kNum)) {
      return Math.abs(uNum - kNum) <= 0.02 * Math.max(1, Math.abs(kNum)) ? m : 0;
    }
    return userAns === keyAns ? m : 0;
  }
  // Self-graded fallback when answer key isn't parsed yet
  if (resp.selfCorrect === true) return parseMarks(q.marks);
  if (resp.selfCorrect === false) {
    const m = parseMarks(q.marks);
    return q.type === "MCQ" ? -(m / 3) : 0;
  }
  return null;
}

export function TestSolver({ questions, initialIndex, initialAttempts }: TestSolverProps) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [indexMap, setIndexMap] = useState<PyqIndexMap>(initialIndex);
  const [attempts, setAttempts] = useState<TestAttempt[]>(initialAttempts);

  // Setup filters
  const [subject, setSubject] = useState("all");
  const [chapter, setChapter] = useState("all");
  const [topic, setTopic] = useState("all");
  const [diffFilter, setDiffFilter] = useState("all");
  const [qCount, setQCount] = useState(15);
  const [minutes, setMinutes] = useState(30);
  const [testTitle, setTestTitle] = useState("Custom GATE EC Practice Test");

  // Active test state
  const [activeQs, setActiveQs] = useState<PyqQuestion[]>([]);
  const [curIdx, setCurIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, QuestionAttempt>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [totalDurationSec, setTotalDurationSec] = useState(0);
  const [activeAttemptId, setActiveAttemptId] = useState<string>("");

  const years = useMemo(
    () => Array.from(new Set(questions.map((q) => q.year))).sort((a, b) => b - a),
    [questions]
  );

  const [selectedGateYear, setSelectedGateYear] = useState<number>(years[0] ?? 2025);

  const yearPool = useMemo(() => {
    return questions
      .filter((q) => q.year === selectedGateYear)
      .sort((a, b) => {
        const markA = parseMarks(a.marks);
        const markB = parseMarks(b.marks);
        if (markA !== markB) return markA - markB;
        return a.id.localeCompare(b.id);
      });
  }, [questions, selectedGateYear]);

  const startYearGateTest = () => {
    if (yearPool.length === 0) return;
    const initResp: Record<string, QuestionAttempt> = {};
    yearPool.forEach((q, idx) => {
      initResp[q.uid] = {
        uid: q.uid,
        response: "",
        markedForReview: false,
        visited: idx === 0,
        timeSpentSec: 0,
      };
    });
    const dur = 180 * 60;
    setTestTitle(`GATE EC ${selectedGateYear} — Full 3hr Paper`);
    setActiveQs(yearPool);
    setResponses(initResp);
    setCurIdx(0);
    setTotalDurationSec(dur);
    setRemainingSec(dur);
    setActiveAttemptId(`gate_${selectedGateYear}_${Date.now()}`);
    setPhase("running");
  };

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

  const pool = useMemo(() => {
    return questions.filter((q) => {
      if (subject !== "all" && q.subject !== subject) return false;
      if (chapter !== "all" && q.chapter !== chapter) return false;
      if (topic !== "all" && !(q.topics ?? []).includes(topic)) return false;
      const d = indexMap[q.uid]?.difficulty;
      if (diffFilter === "unindexed" && d) return false;
      if (
        (diffFilter === "easy" || diffFilter === "medium" || diffFilter === "difficult") &&
        d !== diffFilter
      ) {
        return false;
      }
      return true;
    });
  }, [questions, subject, chapter, topic, diffFilter, indexMap]);

  const persistAttempt = useCallback(async (attempt: TestAttempt) => {
    setAttempts((prev) => {
      const idx = prev.findIndex((a) => a.id === attempt.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = attempt;
        return copy;
      }
      return [attempt, ...prev];
    });
    await fetch("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(attempt),
    });
  }, []);

  const submitTest = useCallback(async () => {
    const maxScore = activeQs.reduce((acc, q) => acc + parseMarks(q.marks), 0);
    let scoreSum = 0;
    let allGraded = true;
    for (const q of activeQs) {
      const g = gradeQuestion(q, responses[q.uid]);
      if (g === null) {
        allGraded = false;
      } else {
        scoreSum += g;
      }
    }

    const attempt: TestAttempt = {
      id: activeAttemptId,
      title: testTitle || "GATE EC Test",
      createdAt: new Date().toISOString(),
      durationSec: totalDurationSec,
      timeUsedSec: Math.max(0, totalDurationSec - remainingSec),
      questionUids: activeQs.map((q) => q.uid),
      responses,
      score: allGraded ? Number(scoreSum.toFixed(2)) : null,
      maxScore,
    };

    await persistAttempt(attempt);
    setPhase("review");
  }, [activeQs, responses, activeAttemptId, testTitle, totalDurationSec, remainingSec, persistAttempt]);

  // Timer tick
  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          clearInterval(t);
          void submitTest();
          return 0;
        }
        return s - 1;
      });
      const curQ = activeQs[curIdx];
      if (curQ) {
        setResponses((prev) => {
          const cur = prev[curQ.uid] ?? {
            uid: curQ.uid,
            response: "",
            markedForReview: false,
            visited: true,
            timeSpentSec: 0,
          };
          return {
            ...prev,
            [curQ.uid]: { ...cur, visited: true, timeSpentSec: cur.timeSpentSec + 1 },
          };
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [phase, activeQs, curIdx, submitTest]);

  const startTest = () => {
    if (pool.length === 0) return;
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, Math.min(qCount, shuffled.length));
    const initResp: Record<string, QuestionAttempt> = {};
    chosen.forEach((q, idx) => {
      initResp[q.uid] = {
        uid: q.uid,
        response: "",
        markedForReview: false,
        visited: idx === 0,
        timeSpentSec: 0,
      };
    });
    const dur = minutes * 60;
    setActiveQs(chosen);
    setResponses(initResp);
    setCurIdx(0);
    setTotalDurationSec(dur);
    setRemainingSec(dur);
    setActiveAttemptId(`test_${Date.now()}`);
    setPhase("running");
  };

  const setDifficultyTag = async (uid: string, diff: Difficulty) => {
    setIndexMap((prev) => ({
      ...prev,
      [uid]: { ...(prev[uid] ?? {}), difficulty: diff, updatedAt: new Date().toISOString() },
    }));
    await fetch("/api/index", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, difficulty: diff }),
    });
  };

  const updateResponse = (uid: string, val: string) => {
    setResponses((prev) => ({
      ...prev,
      [uid]: {
        ...(prev[uid] ?? { uid, response: "", markedForReview: false, visited: true, timeSpentSec: 0 }),
        response: val,
        visited: true,
      },
    }));
  };

  const toggleMsqOption = (uid: string, label: string) => {
    const cur = responses[uid]?.response ?? "";
    const parts = new Set(cur.split(",").map((x) => x.trim()).filter(Boolean));
    if (parts.has(label)) parts.delete(label);
    else parts.add(label);
    updateResponse(uid, Array.from(parts).sort().join(","));
  };

  const toggleReview = (uid: string) => {
    setResponses((prev) => ({
      ...prev,
      [uid]: {
        ...(prev[uid] ?? { uid, response: "", markedForReview: false, visited: true, timeSpentSec: 0 }),
        markedForReview: !prev[uid]?.markedForReview,
        visited: true,
      },
    }));
  };

  const markSelfCorrect = async (uid: string, correct: boolean) => {
    const nextResponses = {
      ...responses,
      [uid]: {
        ...(responses[uid] ?? { uid, response: "", markedForReview: false, visited: true, timeSpentSec: 0 }),
        selfCorrect: correct,
      },
    };
    setResponses(nextResponses);

    const maxScore = activeQs.reduce((acc, q) => acc + parseMarks(q.marks), 0);
    let scoreSum = 0;
    let allGraded = true;
    for (const q of activeQs) {
      const g = gradeQuestion(q, nextResponses[q.uid]);
      if (g === null) allGraded = false;
      else scoreSum += g;
    }

    await persistAttempt({
      id: activeAttemptId,
      title: testTitle || "GATE EC Test",
      createdAt: new Date().toISOString(),
      durationSec: totalDurationSec,
      timeUsedSec: Math.max(0, totalDurationSec - remainingSec),
      questionUids: activeQs.map((q) => q.uid),
      responses: nextResponses,
      score: allGraded ? Number(scoreSum.toFixed(2)) : null,
      maxScore,
    });
  };

  const openPastAttempt = (att: TestAttempt) => {
    const byUid = new Map(questions.map((q) => [q.uid, q]));
    const qs = att.questionUids.map((uid) => byUid.get(uid)).filter((x): x is PyqQuestion => Boolean(x));
    setActiveQs(qs);
    setResponses(att.responses);
    setActiveAttemptId(att.id);
    setTestTitle(att.title);
    setTotalDurationSec(att.durationSec);
    setRemainingSec(Math.max(0, att.durationSec - att.timeUsedSec));
    setPhase("review");
  };

  const curQ = activeQs[curIdx];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            GATE EC Test Series Solver
          </h1>
          <p className="text-sm text-slate-600">
            Timed GATE exam interface with MCQ / MSQ / NAT support, palette, and git-saved attempt history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LayoutList className="h-3.5 w-3.5" />
            PYQ Indexer
          </Link>
        </div>
      </header>

      {phase === "setup" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Year-wise Full 3hr GATE Test */}
            <section className="rounded-xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 to-white p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Year-wise GATE EC Paper (Full 3hr / 180 min)
                  </h2>
                  <p className="text-xs text-slate-600">
                    Simulate an official 180-minute GATE EC paper for any year using all parsed subjects.
                  </p>
                </div>
                <span className="rounded-md bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                  {yearPool.length} Qs · {yearPool.reduce((a, q) => a + parseMarks(q.marks), 0)} Marks
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={selectedGateYear}
                  onChange={(e) => setSelectedGateYear(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800"
                >
                  {years.map((y) => {
                    const cnt = questions.filter((q) => q.year === y).length;
                    return (
                      <option key={y} value={y}>
                        GATE EC {y} ({cnt} Qs parsed)
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  disabled={yearPool.length === 0}
                  onClick={startYearGateTest}
                  className="flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  <Play className="h-4 w-4" />
                  Start 3hr GATE {selectedGateYear}
                </button>
              </div>
            </section>

            {/* Custom Practice Test */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 text-base font-bold text-slate-900">Configure Practice / Mock Test</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-600">Test Title</label>
                <input
                  type="text"
                  value={testTitle}
                  onChange={(e) => setTestTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setChapter("all");
                    setTopic("all");
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All Subjects</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Chapter</label>
                <select
                  value={chapter}
                  onChange={(e) => {
                    setChapter(e.target.value);
                    setTopic("all");
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All Chapters</option>
                  {chapters.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Topic Tag</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All Topics</option>
                  {topics.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Difficulty Filter</label>
                <select
                  value={diffFilter}
                  onChange={(e) => setDiffFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="all">All</option>
                  <option value="easy">Easy only</option>
                  <option value="medium">Medium only</option>
                  <option value="difficult">Difficult only</option>
                  <option value="unindexed">Unindexed only</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Questions (pool: {pool.length})
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, pool.length)}
                  value={qCount}
                  onChange={(e) => setQCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Duration (minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={minutes}
                  onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="text-xs text-slate-500">
                Matching pool: <strong className="text-slate-800">{pool.length}</strong> questions
              </span>
              <button
                type="button"
                disabled={pool.length === 0}
                onClick={startTest}
                className="flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-40"
              >
                <Play className="h-4 w-4" />
                Start Timed Test
              </button>
            </div>
          </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
              <History className="h-4 w-4 text-indigo-600" />
              Past Attempts ({attempts.length})
            </h2>
            {attempts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No saved attempts yet. Completed tests are stored in <code>data/attempts.json</code>.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {attempts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openPastAttempt(a)}
                    className="w-full cursor-pointer rounded-lg border border-slate-200 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/30"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span className="truncate">{a.title}</span>
                      <span className="ml-2 shrink-0 text-indigo-600">
                        {a.score !== null ? `${a.score}/${a.maxScore}` : "Self-check"}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {a.questionUids.length} Qs · {formatTimer(a.timeUsedSec)} used
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {phase === "running" && curQ && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
          {/* Question Area */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                  Q {curIdx + 1} / {activeQs.length}
                </span>
                <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                  {curQ.type} · {curQ.marks ?? "1M"}
                </span>
                <span className="text-xs text-slate-500">{curQ.chapter} ({curQ.year})</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-1 font-mono text-sm font-bold text-slate-800">
                <Clock className="h-4 w-4 text-rose-600" />
                {formatTimer(remainingSec)}
              </div>
            </div>

            <div className="text-[15px] text-slate-800">
              <LatexRenderer content={curQ.question_latex} />
            </div>

            {curQ.diagrams && curQ.diagrams.length > 0 && (
              <div className="my-3 flex flex-wrap gap-3">
                {curQ.diagrams.map((src) => (
                  <img
                    key={src}
                    src={src}
                    alt={`${curQ.id} diagram`}
                    className="max-h-64 rounded-lg border border-slate-200 bg-white p-2"
                  />
                ))}
              </div>
            )}

            {/* Answer Input */}
            <div className="mt-5">
              {curQ.type === "NAT" ? (
                <div className="max-w-xs">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Numerical Answer (NAT)
                  </label>
                  <input
                    type="text"
                    value={responses[curQ.uid]?.response ?? ""}
                    onChange={(e) => updateResponse(curQ.uid, e.target.value)}
                    placeholder="Enter numerical value..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {curQ.options.map((opt) => {
                    const curVal = responses[curQ.uid]?.response ?? "";
                    const selected =
                      curQ.type === "MSQ"
                        ? curVal.split(",").map((x) => x.trim()).includes(opt.label)
                        : curVal === opt.label;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() =>
                          curQ.type === "MSQ"
                            ? toggleMsqOption(curQ.uid, opt.label)
                            : updateResponse(curQ.uid, opt.label)
                        }
                        className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-left text-sm transition ${
                          selected
                            ? "border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs font-bold ${
                            selected
                              ? "bg-indigo-600 text-white"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {opt.label}
                        </span>
                        <div className="min-w-0 flex-1">
                          {opt.text && <LatexRenderer content={opt.text} />}
                          {opt.diagram && (
                            <img
                              src={opt.diagram}
                              alt={`Option ${opt.label}`}
                              className="mt-1 max-h-36 rounded border border-slate-200 bg-white p-1"
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Controls */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleReview(curQ.uid)}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    responses[curQ.uid]?.markedForReview
                      ? "border-purple-400 bg-purple-50 text-purple-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {responses[curQ.uid]?.markedForReview ? "Marked for Review" : "Mark for Review"}
                </button>
                <button
                  type="button"
                  onClick={() => updateResponse(curQ.uid, "")}
                  className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Clear Response
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={curIdx === 0}
                  onClick={() => setCurIdx((i) => Math.max(0, i - 1))}
                  className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40"
                >
                  Previous
                </button>
                {curIdx < activeQs.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const nextIdx = curIdx + 1;
                      const nextUid = activeQs[nextIdx].uid;
                      setResponses((prev) => ({
                        ...prev,
                        [nextUid]: {
                          ...(prev[nextUid] ?? {
                            uid: nextUid,
                            response: "",
                            markedForReview: false,
                            visited: true,
                            timeSpentSec: 0,
                          }),
                          visited: true,
                        },
                      }));
                      setCurIdx(nextIdx);
                    }}
                    className="cursor-pointer rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Save & Next
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void submitTest()}
                    className="cursor-pointer rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Submit Test
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Question Palette */}
          <aside className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              Question Palette
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {activeQs.map((q, idx) => {
                const r = responses[q.uid];
                const answered = Boolean(r?.response.trim());
                const review = Boolean(r?.markedForReview);
                let cls = "bg-slate-100 text-slate-600 border-slate-200";
                if (answered && review) cls = "bg-purple-600 text-white border-purple-600";
                else if (review) cls = "bg-purple-100 text-purple-800 border-purple-300";
                else if (answered) cls = "bg-emerald-600 text-white border-emerald-600";
                else if (r?.visited) cls = "bg-rose-100 text-rose-700 border-rose-300";

                return (
                  <button
                    key={q.uid}
                    type="button"
                    onClick={() => setCurIdx(idx)}
                    className={`cursor-pointer rounded-md border py-1.5 text-xs font-bold ${cls} ${
                      idx === curIdx ? "ring-2 ring-slate-900 ring-offset-1" : ""
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void submitTest()}
              className="mt-5 w-full cursor-pointer rounded-lg bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              Submit Test
            </button>
          </aside>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-4">
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-3">
              <Trophy className="h-8 w-8 text-amber-500" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">{testTitle} — Review</h2>
                <p className="text-xs text-slate-500">
                  Time used: {formatTimer(totalDurationSec - remainingSec)} · Questions: {activeQs.length}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Test
            </button>
          </section>

          {activeQs.map((q, idx) => {
            const r = responses[q.uid];
            const diff = indexMap[q.uid]?.difficulty;
            return (
              <article
                key={q.uid}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                      #{idx + 1} · {q.id}
                    </span>
                    <span className="text-xs font-medium text-indigo-700">{q.chapter}</span>
                    <span className="text-xs text-slate-500">
                      Your answer:{" "}
                      <strong className="text-slate-900">{r?.response || "Unattempted"}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!q.answer && (
                      <>
                        <button
                          type="button"
                          onClick={() => void markSelfCorrect(q.uid, true)}
                          className={`flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-xs font-semibold ${
                            r?.selfCorrect === true
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct
                        </button>
                        <button
                          type="button"
                          onClick={() => void markSelfCorrect(q.uid, false)}
                          className={`flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-xs font-semibold ${
                            r?.selfCorrect === false
                              ? "border-rose-600 bg-rose-600 text-white"
                              : "border-rose-200 text-rose-700 hover:bg-rose-50"
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Wrong
                        </button>
                      </>
                    )}
                    {(["easy", "medium", "difficult"] as Difficulty[]).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => void setDifficultyTag(q.uid, lvl)}
                        className={`cursor-pointer rounded border px-2 py-1 text-xs font-semibold capitalize ${
                          diff === lvl
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-sm text-slate-800">
                  <LatexRenderer content={q.question_latex} />
                </div>
                {q.solution_latex && (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-sm">
                    <div className="mb-1 text-xs font-bold text-emerald-800">
                      Solution {q.answer ? `(Ans: ${q.answer})` : ""}
                    </div>
                    <LatexRenderer content={q.solution_latex} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
