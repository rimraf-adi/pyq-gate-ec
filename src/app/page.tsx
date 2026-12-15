import fs from "fs/promises";
import path from "path";
import { cookies } from "next/headers";
import { PyqIndexer } from "@/components/PyqIndexer";
import { readProfileIndex, readProfilesState } from "@/lib/profiles";
import type { MadeEasyTest, PyqQuestion } from "@/types/pyq";

export const dynamic = "force-dynamic";

async function readJson<T>(relPath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(path.join(process.cwd(), relPath), "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const SUBJECT_NORM: Record<string, string> = {
  "analog circuits": "Analog Electronics",
  "analog circuit": "Analog Electronics",
  "analog communication systems": "Communications",
  "digital communication systems": "Communications",
  communications: "Communications",
  "control systems": "Control Systems",
  "control system": "Control Systems",
  "digital circuits": "Digital Electronics",
  "digital circuit": "Digital Electronics",
  "electronic devices": "Electronic Devices and Circuits",
  electromagnetics: "Electromagnetic Fields and Transmission Lines",
  "engineering mathematics": "Engineering Mathematics",
  "general aptitude": "General Aptitude",
  networks: "Network Theory",
  network: "Network Theory",
  "signals and systems": "Signals and Systems",
  "signal and systems": "Signals and Systems",
  coa: "Computer Organization",
  "computer organisation": "Computer Organization",
  "computer organization": "Computer Organization",
};

function normalizeMadeEasySubject(raw: string): string {
  return SUBJECT_NORM[raw.trim().toLowerCase()] ?? "Other";
}

const FLT_TOPIC_RULES: Array<[RegExp, string, string]> = [
  [/\b(thevenin|norton|kcl|kvl|two-port|resonance|rlc|phasor|inductor|capacitor|resistor)\b/i, "Network Theory", "Circuit Analysis"],
  [/\b(bode|nyquist|routh|root locus|transfer function|state space|pid|gain margin|phase margin|control)\b/i, "Control Systems", "Control Systems"],
  [/\b(op-?amp|bjt|mosfet|diode|zener|oscillator|amplifier|rectifier|cmos)\b/i, "Analog Electronics", "Analog Circuits"],
  [/\b(flip-?flop|counter|k-?map|boolean|multiplexer|mux|register|logic gate|adder|verilog)\b/i, "Digital Electronics", "Digital Logic"],
  [/\b(fermi|semiconductor|pn junction|drift|diffusion|depletion|carrier|hall effect|bandgap)\b/i, "Electronic Devices and Circuits", "Semiconductor Physics"],
  [/\b(fourier|laplace|z-transform|lti|impulse response|convolution|nyquist rate|sampling)\b/i, "Signals and Systems", "Signals & Transforms"],
  [/\b(maxwell|waveguide|transmission line|smith chart|antenna|poynting|dipole|dielectric|magnetic)\b/i, "Electromagnetic Fields and Transmission Lines", "EMFT & Transmission Lines"],
  [/\b(bpsk|qpsk|pcm|fm|am|entropy|channel capacity|snr|ber|psd|autocorrelation|modulat)\b/i, "Communications", "Communication Systems"],
  [/\b(eigen|matrix|determinant|integral|differential equation|probability|taylor|vector|complex)\b/i, "Engineering Mathematics", "Engineering Mathematics"],
];

function inferFltMeta(q: PyqQuestion): { subject: string; chapter: string; topics: string[] } {
  const txt = `${q.question_latex} ${(q.options ?? []).map((o) => o.text).join(" ")}`;
  const matchedTopics: string[] = [];
  let matchedSubj = "";
  for (const [pat, subj, tag] of FLT_TOPIC_RULES) {
    if (pat.test(txt)) {
      if (!matchedSubj) matchedSubj = subj;
      if (!matchedTopics.includes(tag)) matchedTopics.push(tag);
    }
    if (matchedTopics.length >= 3) break;
  }
  if (!matchedSubj) {
    matchedSubj = "General Aptitude";
    matchedTopics.push("General Aptitude");
  }
  return {
    subject: matchedSubj,
    chapter: `Made Easy FLT — ${matchedSubj}`,
    topics: [...matchedTopics, "Made Easy FLT"],
  };
}

export default async function HomePage() {
  const [pyqs, madeEasyTests, profilesState, cookieStore] = await Promise.all([
    readJson<PyqQuestion[]>("data/questions.json", []),
    readJson<MadeEasyTest[]>("data/made-easy-tests.json", []),
    readProfilesState(),
    cookies(),
  ]);

  // Include all Made Easy tests in Explore Archive:
  // Subjectwise & Topicwise map to their test subject; FLTs infer subject & topicwise tags (no FLT test-name clutter)
  const madeEasyQs = madeEasyTests.flatMap((t) => {
    const isSubjOrTopic = t.category === "Subjectwise" || t.category === "Topicwise";
    if (isSubjOrTopic) {
      const rawSubj = t.subjects.find((s) => s !== "Technical (Core)") ?? t.subjects[0] ?? "Other";
      const mappedSubj = normalizeMadeEasySubject(rawSubj);
      const chapterLabel = `Made Easy ${t.category} — ${mappedSubj}`;
      return t.questions.map((q) => ({
        ...q,
        source: "made-easy" as const,
        subject: mappedSubj,
        chapter: chapterLabel,
        topics: [t.category, mappedSubj, `Made Easy ${t.year === "gate_2026" ? "2026" : "2025"}`],
      }));
    }
    return t.questions.map((q) => {
      const meta = inferFltMeta(q);
      return {
        ...q,
        source: "made-easy" as const,
        subject: meta.subject,
        chapter: meta.chapter,
        topics: meta.topics,
      };
    });
  });

  const pyqTagged = pyqs.map((q) => ({ ...q, source: "pyq" as const }));
  const questions = [...pyqTagged, ...madeEasyQs];
  const cookiePid = cookieStore.get("gate_ec_profile")?.value;
  const activeId =
    cookiePid && profilesState.profiles.some((p) => p.id === cookiePid)
      ? cookiePid
      : profilesState.activeProfileId;
  const effectiveState = { ...profilesState, activeProfileId: activeId };
  const initialIndex = await readProfileIndex(activeId);

  return (
    <PyqIndexer
      questions={questions}
      initialIndex={initialIndex}
      initialProfilesState={effectiveState}
    />
  );
}
