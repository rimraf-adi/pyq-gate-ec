"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calculator,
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
import { ProfileSwitcher } from "./ProfileSwitcher";
import ScientificCalculator from "./ScientificCalculator";
import type {
  Difficulty,
  MadeEasyTest,
  ProfilesState,
  PyqIndexMap,
  PyqQuestion,
  QuestionAttempt,
  TestAttempt,
} from "@/types/pyq";

interface TestSolverProps {
  questions: PyqQuestion[];
  madeEasyTests: MadeEasyTest[];
  initialIndex: PyqIndexMap;
  initialAttempts: TestAttempt[];
  initialProfilesState: ProfilesState;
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
    const uNum = Number(userAns);
    if (Number.isFinite(uNum)) {
      const parts = keyAns.split(/\s*(?:\bor\b|;|\/)\s*/i);
      const matched = parts.some((part) => {
        const rangeMatch = part.match(/^\s*(-?\d+(?:\.\d+)?)\s*(?:to|:|-)\s*(-?\d+(?:\.\d+)?)\s*$/i);
        if (rangeMatch) {
          const lo = Number(rangeMatch[1]);
          const hi = Number(rangeMatch[2]);
          return uNum >= Math.min(lo, hi) - 1e-9 && uNum <= Math.max(lo, hi) + 1e-9;
        }
        const kNum = Number(part.trim());
        return Number.isFinite(kNum) && Math.abs(uNum - kNum) <= 0.02 * Math.max(1, Math.abs(kNum));
      });
      return matched ? m : 0;
    }
    return userAns === keyAns ? m : 0;
  }
  if (resp.selfCorrect === true) return parseMarks(q.marks);
  if (resp.selfCorrect === false) {
    const m = parseMarks(q.marks);
    return q.type === "MCQ" ? -(m / 3) : 0;
  }
  return null;
}

export function TestSolver({
  questions,
  madeEasyTests,
  initialIndex,
  initialAttempts,
  initialProfilesState,
}: TestSolverProps) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [setupMode, setSetupMode] = useState<"year" | "custom" | "madeeasy">("year");
  const [runMode, setRunMode] = useState<"final" | "practice">("final");
  const [revealedPractice, setRevealedPractice] = useState<Record<string, boolean>>({});
  const [meYear, setMeYear] = useState<string>("gate_2026");
  const [meCategory, setMeCategory] = useState<string>("all");
  const [calcOpen, setCalcOpen] = useState(false);
  const [profilesState, setProfilesState] = useState<ProfilesState>(initialProfilesState);
  const [indexMap, setIndexMap] = useState<PyqIndexMap>(initialIndex);
  const [attempts, setAttempts] = useState<TestAttempt[]>(initialAttempts);

  const handleProfileChange = async (next: ProfilesState) => {
    setProfilesState(next);
    const pid = encodeURIComponent(next.activeProfileId);
    const [idxRes, attRes] = await Promise.all([
      fetch(`/api/index?profileId=${pid}`),
      fetch(`/api/attempts?profileId=${pid}`),
    ]);
    if (idxRes.ok) setIndexMap((await idxRes.json()) as PyqIndexMap);
    if (attRes.ok) setAttempts((await attRes.json()) as TestAttempt[]);
  };

  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState("");
  const [selectedDiffs, setSelectedDiffs] = useState<Array<"easy" | "medium" | "difficult" | "unindexed">>([
    "easy",
    "medium",
    "difficult",
    "unindexed",
  ]);
  const [selectedStatuses, setSelectedStatuses] = useState<Array<"unattempted" | "wrong" | "correct">>([
    "unattempted",
    "wrong",
    "correct",
  ]);
  const [qCount, setQCount] = useState(15);
  const [minutes, setMinutes] = useState(30);
  const [testTitle, setTestTitle] = useState("Custom GATE EC Practice Test");

  const [activeQs, setActiveQs] = useState<PyqQuestion[]>([]);
  const [curIdx, setCurIdx] = useState(0);
  const [responses, setResponses] = useState<Record<string, QuestionAttempt>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [totalDurationSec, setTotalDurationSec] = useState(0);
  const [activeAttemptId, setActiveAttemptId] = useState<string>("");
  const [testHydrated, setTestHydrated] = useState(false);

  const years = useMemo(
    () => Array.from(new Set(questions.map((q) => q.year))).sort((a, b) => b - a),
    [questions]
  );

  const [selectedGateYear, setSelectedGateYear] = useState<number>(years[0] ?? 2025);

  // Restore active test session & setup preferences on mount so refresh never loses progress
  useEffect(() => {
    try {
      const pid = profilesState.activeProfileId || "default";
      const raw = localStorage.getItem(`gate_ec_test_session_${pid}`);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.setupMode) setSetupMode(saved.setupMode);
        if (saved.runMode) setRunMode(saved.runMode);
        if (saved.meYear) setMeYear(saved.meYear);
        if (saved.meCategory) setMeCategory(saved.meCategory);
        if (saved.selectedGateYear) setSelectedGateYear(saved.selectedGateYear);
        if (saved.phase === "running" || saved.phase === "review") {
          const qMap = new Map(questions.map((q) => [q.uid, q]));
          for (const t of madeEasyTests) {
            for (const q of t.questions) qMap.set(q.uid, q);
          }
          const restoredQs = (saved.activeQUids as string[] | undefined)
            ?.map((uid) => qMap.get(uid))
            .filter((x): x is PyqQuestion => Boolean(x));
          if (restoredQs && restoredQs.length > 0) {
            setActiveQs(restoredQs);
            setCurIdx(Math.min(saved.curIdx ?? 0, restoredQs.length - 1));
            setResponses(saved.responses ?? {});
            setRevealedPractice(saved.revealedPractice ?? {});
            setRemainingSec(saved.remainingSec ?? 0);
            setTotalDurationSec(saved.totalDurationSec ?? 0);
            setTestTitle(saved.testTitle ?? "GATE EC Test");
            setActiveAttemptId(saved.activeAttemptId ?? "");
            setPhase(saved.phase);
          }
        }
      }
    } catch {
      // ignore restore errors
    } finally {
      setTestHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profilesState.activeProfileId]);

  useEffect(() => {
    if (!testHydrated) return;
    try {
      const pid = profilesState.activeProfileId || "default";
      localStorage.setItem(
        `gate_ec_test_session_${pid}`,
        JSON.stringify({
          phase,
          setupMode,
          runMode,
          meYear,
          meCategory,
          selectedGateYear,
          testTitle,
          activeAttemptId,
          activeQUids: activeQs.map((q) => q.uid),
          curIdx,
          responses,
          revealedPractice,
          remainingSec,
          totalDurationSec,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [
    testHydrated,
    profilesState.activeProfileId,
    phase,
    setupMode,
    runMode,
    meYear,
    meCategory,
    selectedGateYear,
    testTitle,
    activeAttemptId,
    activeQs,
    curIdx,
    responses,
    revealedPractice,
    remainingSec,
    totalDurationSec,
  ]);

  const yearPool = useMemo(() => {
    return questions
      .filter(
        (q) =>
          q.year === selectedGateYear &&
          (q.subject !== "General Aptitude" || q.is_ec_session)
      )
      .sort((a, b) => {
        // Put General Aptitude first (like real GATE), then Maths, then Core EC
        const secOrder = (s: string) =>
          s === "General Aptitude" ? 0 : s === "Engineering Mathematics" ? 1 : 2;
        const sa = secOrder(a.subject);
        const sb = secOrder(b.subject);
        if (sa !== sb) return sa - sb;
        const markA = parseMarks(a.marks);
        const markB = parseMarks(b.marks);
        if (markA !== markB) return markA - markB;
        return a.id.localeCompare(b.id);
      });
  }, [questions, selectedGateYear]);

  const subjects = useMemo(
    () => Array.from(new Set(questions.map((q) => q.subject))).sort(),
    [questions]
  );

  const chapters = useMemo(() => {
    const base =
      selectedSubjects.length === 0
        ? questions
        : questions.filter((q) => selectedSubjects.includes(q.subject));
    return Array.from(new Set(base.map((q) => q.chapter))).sort();
  }, [questions, selectedSubjects]);

  const topics = useMemo(() => {
    const base = questions.filter(
      (q) =>
        (selectedSubjects.length === 0 || selectedSubjects.includes(q.subject)) &&
        (selectedChapters.length === 0 || selectedChapters.includes(q.chapter))
    );
    const set = new Set<string>();
    for (const q of base) {
      for (const t of q.topics ?? []) set.add(t);
    }
    return Array.from(set).sort();
  }, [questions, selectedSubjects, selectedChapters]);

  // Compute latest attempt status per question for the active profile
  const statusByUid = useMemo(() => {
    const map = new Map<string, "unattempted" | "wrong" | "correct">();
    const qByUid = new Map(questions.map((q) => [q.uid, q]));
    // attempts is newest-first; iterate oldest-to-newest so latest attempt wins
    for (let i = attempts.length - 1; i >= 0; i--) {
      const att = attempts[i];
      for (const [uid, resp] of Object.entries(att.responses || {})) {
        if (!resp.response?.trim() && resp.selfCorrect == null) continue;
        const q = qByUid.get(uid);
        if (!q) continue;
        const g = gradeQuestion(q, resp);
        if (g !== null) {
          map.set(uid, g > 0 ? "correct" : "wrong");
        }
      }
    }
    return map;
  }, [attempts, questions]);

  const pool = useMemo(() => {
    return questions.filter((q) => {
      if (selectedSubjects.length > 0 && !selectedSubjects.includes(q.subject)) return false;
      if (selectedChapters.length > 0 && !selectedChapters.includes(q.chapter)) return false;
      if (selectedTopics.length > 0 && !(q.topics ?? []).some((t) => selectedTopics.includes(t))) {
        return false;
      }
      const d = indexMap[q.uid]?.difficulty ?? "unindexed";
      if (!selectedDiffs.includes(d)) return false;

      const st = statusByUid.get(q.uid) ?? "unattempted";
      if (!selectedStatuses.includes(st)) return false;
      return true;
    });
  }, [questions, selectedSubjects, selectedChapters, selectedTopics, selectedDiffs, selectedStatuses, statusByUid, indexMap]);

  const toggleArr = <T,>(arr: T[], val: T, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
    setter(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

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
      body: JSON.stringify({ ...attempt, profileId: profilesState.activeProfileId }),
    });
  }, [profilesState.activeProfileId]);

  const submitTest = useCallback(async () => {
    const maxScore = activeQs.reduce((acc, q) => acc + parseMarks(q.marks), 0);
    let scoreSum = 0;
    let allGraded = true;
    for (const q of activeQs) {
      const g = gradeQuestion(q, responses[q.uid]);
      if (g === null) allGraded = false;
      else scoreSum += g;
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

  useEffect(() => {
    if (phase !== "running" || runMode === "practice") return;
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
  }, [phase, runMode, activeQs, curIdx, submitTest]);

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
    setRevealedPractice({});
    setActiveAttemptId(`gate_${selectedGateYear}_${Date.now()}`);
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
      body: JSON.stringify({ uid, profileId: profilesState.activeProfileId, difficulty: diff }),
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

  const startMadeEasyTest = (t: MadeEasyTest) => {
    if (t.questions.length === 0) return;
    const initResp: Record<string, QuestionAttempt> = {};
    t.questions.forEach((q, idx) => {
      initResp[q.uid] = {
        uid: q.uid,
        response: "",
        markedForReview: false,
        visited: idx === 0,
        timeSpentSec: 0,
      };
    });
    const dur = (t.durationMinutes || 180) * 60;
    setTestTitle(t.title);
    setActiveQs(t.questions);
    setResponses(initResp);
    setCurIdx(0);
    setTotalDurationSec(dur);
    setRemainingSec(dur);
    setActiveAttemptId(`me_${t.year}_${t.num}_${Date.now()}`);
    setPhase("running");
  };

  const openPastAttempt = (att: TestAttempt) => {
    const allPool = [...questions, ...madeEasyTests.flatMap((t) => t.questions)];
    const byUid = new Map(allPool.map((q) => [q.uid, q]));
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
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-4">
        <div>
          <Link
            href="/"
            className="flex items-center gap-2 font-mono text-sm font-bold tracking-widest uppercase text-black hover:opacity-75"
          >
            <span className="bg-black px-1.5 py-0.5 text-white">EC</span>
            <span>TEST LAB</span>
          </Link>
          <p className="mt-1 font-mono text-xs text-neutral-500">
            Year-wise 180-min papers · Made Easy series · Custom drills · Scientific calculator
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ProfileSwitcher
            profilesState={profilesState}
            onProfileChange={(next) => void handleProfileChange(next)}
          />
          <Link
            href="/indexed"
            className="border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black"
          >
            Indexed
          </Link>
          <Link
            href="/notes"
            className="border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black"
          >
            Short Notes
          </Link>
          <Link
            href="/"
            className="flex items-center gap-1.5 border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black"
          >
            <LayoutList className="h-3.5 w-3.5" />
            PYQ Explorer
          </Link>
        </div>
      </header>

      {phase === "setup" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {/* Practice Mode vs Final Test Mode */}
            <div className="flex flex-wrap items-center justify-between gap-2 border border-neutral-200 bg-white px-4 py-2.5">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
                Attempt Mode
              </span>
              <div className="flex border border-neutral-300">
                <button
                  type="button"
                  onClick={() => setRunMode("final")}
                  className={`cursor-pointer px-3 py-1 text-xs font-semibold ${
                    runMode === "final" ? "bg-black text-white" : "bg-white text-neutral-600 hover:text-black"
                  }`}
                >
                  Final Test Mode (Timed)
                </button>
                <button
                  type="button"
                  onClick={() => setRunMode("practice")}
                  className={`cursor-pointer border-l border-neutral-300 px-3 py-1 text-xs font-semibold ${
                    runMode === "practice" ? "bg-black text-white" : "bg-white text-neutral-600 hover:text-black"
                  }`}
                >
                  Practice Mode (Live Solutions)
                </button>
              </div>
            </div>

            {/* Mode Switcher: Year-wise vs Made Easy vs Custom */}
            <div className="grid grid-cols-3 border border-neutral-300 bg-white">
              <button
                type="button"
                onClick={() => setSetupMode("year")}
                className={`cursor-pointer py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                  setupMode === "year"
                    ? "bg-black text-white"
                    : "bg-white text-neutral-600 hover:text-black"
                }`}
              >
                GATE Year-wise
              </button>
              <button
                type="button"
                onClick={() => setSetupMode("madeeasy")}
                className={`cursor-pointer border-l border-neutral-300 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                  setupMode === "madeeasy"
                    ? "bg-black text-white"
                    : "bg-white text-neutral-600 hover:text-black"
                }`}
              >
                Made Easy ({madeEasyTests.length})
              </button>
              <button
                type="button"
                onClick={() => setSetupMode("custom")}
                className={`cursor-pointer border-l border-neutral-300 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                  setupMode === "custom"
                    ? "bg-black text-white"
                    : "bg-white text-neutral-600 hover:text-black"
                }`}
              >
                Custom Test
              </button>
            </div>

            {setupMode === "madeeasy" ? (
              <section className="border border-black bg-white p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-black">Made Easy GATE EC Test Series</h2>
                    <p className="text-xs text-neutral-600">
                      Full Syllabus (Basic, Mock, Advance), Subjectwise &amp; Topicwise tests.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={meYear}
                      onChange={(e) => setMeYear(e.target.value)}
                      className="border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="gate_2026">GATE 2026</option>
                      <option value="gate_2025">GATE 2025</option>
                    </select>
                    <select
                      value={meCategory}
                      onChange={(e) => setMeCategory(e.target.value)}
                      className="border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="all">All Categories</option>
                      <option value="Advance">Advance</option>
                      <option value="Mock">Mock</option>
                      <option value="Basic">Basic</option>
                      <option value="Subjectwise">Subjectwise</option>
                      <option value="Topicwise">Topicwise</option>
                    </select>
                  </div>
                </div>
                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {madeEasyTests
                    .filter((t) => t.year === meYear && (meCategory === "all" || t.category === meCategory))
                    .map((t) => (
                      <div
                        key={t.id}
                        className="flex flex-wrap items-center justify-between gap-2 border border-neutral-200 p-3 transition hover:border-black"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-black">{t.title}</div>
                          <div className="mt-0.5 font-mono text-[11px] text-neutral-500">
                            {t.category} · {t.questionCount} Qs · {t.totalMarks}M · {t.durationMinutes} min
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => startMadeEasyTest(t)}
                          className="flex cursor-pointer items-center gap-1.5 bg-black px-3 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800"
                        >
                          <Play className="h-3 w-3" />
                          Start
                        </button>
                      </div>
                    ))}
                </div>
              </section>
            ) : setupMode === "year" ? (
              <section className="border border-black bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-black">
                      Year-wise GATE EC Paper (180 min)
                    </h2>
                    <p className="text-xs text-neutral-600">
                      Full 3-hour simulation using all parsed questions for the selected GATE year.
                    </p>
                  </div>
                  <span className="border border-neutral-300 px-2.5 py-1 font-mono text-xs font-semibold text-black">
                    {yearPool.length} Qs · {yearPool.reduce((a, q) => a + parseMarks(q.marks), 0)}M
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={selectedGateYear}
                    onChange={(e) => setSelectedGateYear(Number(e.target.value))}
                    className="border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-black"
                  >
                    {years.map((y) => {
                      const cnt = questions.filter(
                        (q) =>
                          q.year === y &&
                          (q.subject !== "General Aptitude" || q.is_ec_session)
                      ).length;
                      return (
                        <option key={y} value={y}>
                          GATE EC {y} ({cnt} Qs)
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    disabled={yearPool.length === 0}
                    onClick={startYearGateTest}
                    className="flex cursor-pointer items-center gap-2 bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-40"
                  >
                    <Play className="h-4 w-4" />
                    Start 3hr GATE {selectedGateYear}
                  </button>
                </div>
              </section>
            ) : (
              <section className="border border-black bg-white p-5">
              <h2 className="mb-4 text-base font-bold text-black">Custom Practice Test</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-mono text-xs font-semibold text-neutral-600">
                    Test Title
                  </label>
                  <input
                    type="text"
                    value={testTitle}
                    onChange={(e) => setTestTitle(e.target.value)}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm focus:border-black focus:outline-none"
                  />
                </div>

                {/* Subjects Checkboxes */}
                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="font-mono text-xs font-semibold text-neutral-600">
                      Subjects ({selectedSubjects.length === 0 ? "All" : `${selectedSubjects.length} selected`})
                    </label>
                    {selectedSubjects.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubjects([]);
                          setSelectedChapters([]);
                          setSelectedTopics([]);
                        }}
                        className="cursor-pointer font-mono text-[11px] text-neutral-500 underline hover:text-black"
                      >
                        Reset (All)
                      </button>
                    )}
                  </div>
                  <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto border border-neutral-200 p-2.5 sm:grid-cols-2">
                    {subjects.map((s) => {
                      const checked = selectedSubjects.includes(s);
                      return (
                        <label
                          key={s}
                          className="flex cursor-pointer items-center gap-2 text-xs text-black"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              toggleArr(selectedSubjects, s, setSelectedSubjects);
                              setSelectedChapters([]);
                              setSelectedTopics([]);
                            }}
                            className="accent-black"
                          />
                          <span className="truncate">{s}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Chapters Checkboxes */}
                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="font-mono text-xs font-semibold text-neutral-600">
                      Chapters ({selectedChapters.length === 0 ? "All" : `${selectedChapters.length} selected`})
                    </label>
                    {selectedChapters.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedChapters([]);
                          setSelectedTopics([]);
                        }}
                        className="cursor-pointer font-mono text-[11px] text-neutral-500 underline hover:text-black"
                      >
                        Reset (All)
                      </button>
                    )}
                  </div>
                  <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto border border-neutral-200 p-2.5 sm:grid-cols-2">
                    {chapters.map((c) => {
                      const checked = selectedChapters.includes(c);
                      return (
                        <label
                          key={c}
                          className="flex cursor-pointer items-center gap-2 text-xs text-black"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              toggleArr(selectedChapters, c, setSelectedChapters);
                              setSelectedTopics([]);
                            }}
                            className="accent-black"
                          />
                          <span className="truncate">{c}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Topic Tags Checkboxes */}
                <div className="sm:col-span-2">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="font-mono text-xs font-semibold text-neutral-600">
                      Topic Tags ({selectedTopics.length === 0 ? "All" : `${selectedTopics.length} selected`})
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={topicSearch}
                        onChange={(e) => setTopicSearch(e.target.value)}
                        placeholder="Filter tags..."
                        className="w-36 border border-neutral-300 px-2 py-0.5 text-xs focus:border-black focus:outline-none"
                      />
                      {selectedTopics.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedTopics([])}
                          className="cursor-pointer font-mono text-[11px] text-neutral-500 underline hover:text-black"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto border border-neutral-200 p-2.5 sm:grid-cols-2">
                    {topics
                      .filter(
                        (t) =>
                          !topicSearch.trim() ||
                          t.toLowerCase().includes(topicSearch.trim().toLowerCase())
                      )
                      .map((t) => {
                        const checked = selectedTopics.includes(t);
                        return (
                          <label
                            key={t}
                            className="flex cursor-pointer items-center gap-2 text-xs text-black"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleArr(selectedTopics, t, setSelectedTopics)}
                              className="accent-black"
                            />
                            <span className="truncate">{t}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>

                {/* Difficulty Checkboxes */}
                <div>
                  <label className="mb-1.5 block font-mono text-xs font-semibold text-neutral-600">
                    Difficulty
                  </label>
                  <div className="flex flex-wrap gap-3 border border-neutral-200 p-2.5">
                    {(["easy", "medium", "difficult", "unindexed"] as const).map((d) => (
                      <label
                        key={d}
                        className="flex cursor-pointer items-center gap-1.5 text-xs capitalize text-black"
                      >
                        <input
                          type="checkbox"
                          checked={selectedDiffs.includes(d)}
                          onChange={() => toggleArr(selectedDiffs, d, setSelectedDiffs)}
                          className="accent-black"
                        />
                        {d}
                      </label>
                    ))}
                  </div>
                </div>

                {/* Attempt Status Checkboxes */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="font-mono text-xs font-semibold text-neutral-600">
                      Attempt Status
                    </label>
                    <button
                      type="button"
                      onClick={() => setSelectedStatuses(["unattempted", "wrong"])}
                      className="cursor-pointer font-mono text-[11px] text-black underline hover:opacity-70"
                    >
                      Only Wrong / Unattempted
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-3 border border-neutral-200 p-2.5">
                    {(["unattempted", "wrong", "correct"] as const).map((st) => (
                      <label
                        key={st}
                        className="flex cursor-pointer items-center gap-1.5 text-xs capitalize text-black"
                      >
                        <input
                          type="checkbox"
                          checked={selectedStatuses.includes(st)}
                          onChange={() => toggleArr(selectedStatuses, st, setSelectedStatuses)}
                          className="accent-black"
                        />
                        {st}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-mono text-xs font-semibold text-neutral-600">
                    Questions (pool: {pool.length})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, pool.length)}
                    value={qCount}
                    onChange={(e) => setQCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-xs font-semibold text-neutral-600">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={minutes}
                    onChange={(e) => setMinutes(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-neutral-100 pt-4">
                <span className="font-mono text-xs text-neutral-500">
                  Pool: <strong className="text-black">{pool.length}</strong> Qs
                </span>
                <button
                  type="button"
                  disabled={pool.length === 0}
                  onClick={startTest}
                  className="flex cursor-pointer items-center gap-2 bg-black px-5 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-40"
                >
                  <Play className="h-4 w-4" />
                  {runMode === "practice" ? "Start Practice Test" : "Start Timed Test"}
                </button>
              </div>
            </section>
            )}
          </div>

          <section className="border border-neutral-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-black">
              <History className="h-4 w-4" />
              Past Attempts ({attempts.length})
            </h2>
            {attempts.length === 0 ? (
              <p className="text-xs text-neutral-500">
                No saved attempts yet for{" "}
                <strong className="text-black">
                  {profilesState.profiles.find((p) => p.id === profilesState.activeProfileId)?.name ??
                    profilesState.activeProfileId}
                </strong>
                . Stored in{" "}
                <code>
                  {profilesState.activeProfileId === "default"
                    ? "data/attempts.json"
                    : `data/profiles/${profilesState.activeProfileId}/attempts.json`}
                </code>
                .
              </p>
            ) : (
              <div className="max-h-96 space-y-2.5 overflow-y-auto">
                {attempts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openPastAttempt(a)}
                    className="w-full cursor-pointer border border-neutral-200 p-3 text-left transition hover:border-black"
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-black">
                      <span className="truncate">{a.title}</span>
                      <span className="ml-2 shrink-0 font-mono">
                        {a.score !== null ? `${a.score}/${a.maxScore}` : "Self-check"}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-neutral-500">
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
          <div className="border border-neutral-200 bg-white p-5 lg:col-span-3">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
              <div className="flex items-center gap-2">
                <span className="bg-black px-2.5 py-1 font-mono text-xs font-bold text-white">
                  Q {curIdx + 1} / {activeQs.length}
                </span>
                <span className="border border-neutral-300 px-2 py-0.5 font-mono text-xs font-semibold text-black">
                  {curQ.type} · {curQ.marks ?? "1M"}
                </span>
                <span className="text-xs text-neutral-500">{curQ.chapter} ({curQ.year})</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalcOpen((o) => !o)}
                  className="flex cursor-pointer items-center gap-1.5 border border-neutral-300 bg-white px-2.5 py-1 text-xs font-semibold text-black hover:border-black"
                >
                  <Calculator className="h-3.5 w-3.5" />
                  Calculator
                </button>
                <div className="flex items-center gap-2 border border-black px-3 py-1 font-mono text-sm font-bold text-black">
                  <Clock className="h-4 w-4" />
                  {runMode === "practice" ? "PRACTICE" : formatTimer(remainingSec)}
                </div>
              </div>
            </div>
            <ScientificCalculator open={calcOpen} onClose={() => setCalcOpen(false)} />

            <div className="text-[15px] text-black">
              <LatexRenderer content={curQ.question_latex} />
            </div>

            {curQ.diagrams && curQ.diagrams.length > 0 && (
              <div className="my-3 flex flex-wrap gap-3">
                {curQ.diagrams.map((src) => (
                  <img
                    key={src}
                    src={src}
                    alt={`${curQ.id} diagram`}
                    className="max-h-64 border border-neutral-200 bg-white p-2"
                  />
                ))}
              </div>
            )}

            <div className="mt-5">
              {curQ.type === "NAT" ? (
                <div className="max-w-xs">
                  <label className="mb-1 block font-mono text-xs font-semibold text-neutral-600">
                    Numerical Answer (NAT)
                  </label>
                  <input
                    type="text"
                    value={responses[curQ.uid]?.response ?? ""}
                    onChange={(e) => updateResponse(curQ.uid, e.target.value)}
                    placeholder="Enter numerical value..."
                    className="w-full border border-neutral-400 px-3 py-2 font-mono text-sm focus:border-black focus:outline-none"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {curQ.options.map((opt, idx) => {
                    const curVal = responses[curQ.uid]?.response ?? "";
                    const selected =
                      curQ.type === "MSQ"
                        ? curVal.split(",").map((x) => x.trim()).includes(opt.label)
                        : curVal === opt.label;
                    return (
                      <button
                        key={`${opt.label}-${idx}`}
                        type="button"
                        onClick={() =>
                          curQ.type === "MSQ"
                            ? toggleMsqOption(curQ.uid, opt.label)
                            : updateResponse(curQ.uid, opt.label)
                        }
                        className={`flex cursor-pointer items-start gap-2.5 border p-3 text-left text-sm transition ${
                          selected
                            ? "border-black bg-neutral-100 ring-1 ring-black"
                            : "border-neutral-200 bg-white hover:border-neutral-400"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center font-mono text-xs font-bold ${
                            selected ? "bg-black text-white" : "border border-neutral-300 text-black"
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
                              className="mt-1 max-h-36 border border-neutral-200 bg-white p-1"
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleReview(curQ.uid)}
                  className={`flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold ${
                    responses[curQ.uid]?.markedForReview
                      ? "border-black bg-black text-white"
                      : "border-neutral-300 text-neutral-700 hover:border-black"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {responses[curQ.uid]?.markedForReview ? "Marked for Review" : "Mark for Review"}
                </button>
                <button
                  type="button"
                  onClick={() => updateResponse(curQ.uid, "")}
                  className="cursor-pointer border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:border-black"
                >
                  Clear
                </button>
                {runMode === "practice" && (
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedPractice((prev) => ({ ...prev, [curQ.uid]: !prev[curQ.uid] }))
                    }
                    className={`cursor-pointer border px-3 py-1.5 text-xs font-semibold ${
                      revealedPractice[curQ.uid]
                        ? "border-black bg-black text-white"
                        : "border-black bg-white text-black hover:bg-neutral-100"
                    }`}
                  >
                    {revealedPractice[curQ.uid] ? "Hide Solution" : "Check & Show Solution"}
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={curIdx === 0}
                  onClick={() => setCurIdx((i) => Math.max(0, i - 1))}
                  className="cursor-pointer border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-30"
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
                    className="cursor-pointer bg-black px-4 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800"
                  >
                    Save & Next
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void submitTest()}
                    className="cursor-pointer bg-black px-4 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800"
                  >
                    Submit Test
                  </button>
                )}
              </div>
            </div>

            {runMode === "practice" && revealedPractice[curQ.uid] && (
              <div className="mt-4 border border-black bg-neutral-50 p-4 text-sm">
                <div className="mb-1.5 flex items-center justify-between border-b border-neutral-200 pb-1 font-mono text-xs font-bold text-black">
                  <span>SOLUTION (PRACTICE MODE)</span>
                  {curQ.answer && <span>ANS: {curQ.answer}</span>}
                </div>
                {curQ.solution_latex ? (
                  <LatexRenderer content={curQ.solution_latex} />
                ) : (
                  <p className="font-mono text-xs text-neutral-500">
                    Solution not yet parsed for this question.
                  </p>
                )}
              </div>
            )}
          </div>

          <aside className="border border-neutral-200 bg-white p-4">
            <h3 className="mb-3 font-mono text-xs font-bold uppercase tracking-wider text-neutral-500">
              Palette
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {activeQs.map((q, idx) => {
                const r = responses[q.uid];
                const answered = Boolean(r?.response.trim());
                const review = Boolean(r?.markedForReview);
                let cls = "bg-white text-neutral-500 border-neutral-200";
                if (answered && review) cls = "bg-neutral-800 text-white border-black";
                else if (review) cls = "bg-neutral-200 text-black border-black";
                else if (answered) cls = "bg-black text-white border-black";
                else if (r?.visited) cls = "bg-neutral-100 text-black border-neutral-400";

                return (
                  <button
                    key={q.uid}
                    type="button"
                    onClick={() => setCurIdx(idx)}
                    className={`cursor-pointer border py-1.5 font-mono text-xs font-bold ${cls} ${
                      idx === curIdx ? "ring-2 ring-black ring-offset-1" : ""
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
              className="mt-5 w-full cursor-pointer bg-black py-2 text-xs font-semibold text-white hover:bg-neutral-800"
            >
              Submit Test
            </button>
          </aside>
        </div>
      )}

      {phase === "review" && (
        <div className="space-y-4">
          <section className="flex flex-wrap items-center justify-between gap-4 border border-black bg-white p-5">
            <div className="flex items-center gap-3">
              <Trophy className="h-7 w-7 text-black" />
              <div>
                <h2 className="text-lg font-bold text-black">{testTitle} — Review</h2>
                <p className="font-mono text-xs text-neutral-500">
                  Time used: {formatTimer(totalDurationSec - remainingSec)} · {activeQs.length} Qs
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="flex cursor-pointer items-center gap-1.5 border border-neutral-300 px-3 py-2 text-xs font-semibold text-black hover:border-black"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Test
            </button>
          </section>

          {activeQs.map((q, idx) => {
            const r = responses[q.uid];
            const diff = indexMap[q.uid]?.difficulty;
            return (
              <article key={q.uid} className="border border-neutral-200 bg-white p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="bg-black px-2 py-0.5 font-mono text-xs font-bold text-white">
                      #{idx + 1} · {q.id}
                    </span>
                    <span className="text-xs font-medium text-neutral-700">{q.chapter}</span>
                    <span className="font-mono text-xs text-neutral-500">
                      Ans: <strong className="text-black">{r?.response || "—"}</strong>
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!q.answer && (
                      <>
                        <button
                          type="button"
                          onClick={() => void markSelfCorrect(q.uid, true)}
                          className={`flex cursor-pointer items-center gap-1 border px-2 py-1 text-xs font-semibold ${
                            r?.selfCorrect === true
                              ? "border-black bg-black text-white"
                              : "border-neutral-300 text-neutral-700 hover:border-black"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct
                        </button>
                        <button
                          type="button"
                          onClick={() => void markSelfCorrect(q.uid, false)}
                          className={`flex cursor-pointer items-center gap-1 border px-2 py-1 text-xs font-semibold ${
                            r?.selfCorrect === false
                              ? "border-black bg-black text-white"
                              : "border-neutral-300 text-neutral-700 hover:border-black"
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
                        className={`cursor-pointer border px-2 py-1 text-xs font-semibold capitalize ${
                          diff === lvl
                            ? "border-black bg-black text-white"
                            : "border-neutral-300 text-neutral-600 hover:border-black"
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="text-sm text-black">
                  <LatexRenderer content={q.question_latex} />
                </div>
                <div className="mt-3 border border-neutral-300 bg-neutral-50 p-4 text-sm">
                  <div className="mb-1.5 flex items-center justify-between border-b border-neutral-200 pb-1 font-mono text-xs font-bold text-black">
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
                      {q.solution_diagrams.map((src) => (
                        <img
                          key={src}
                          src={src}
                          alt={`${q.id} solution diagram`}
                          className="max-h-64 border border-neutral-200 bg-white p-2"
                        />
                      ))}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
