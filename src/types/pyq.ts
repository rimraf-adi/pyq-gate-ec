export type Difficulty = "easy" | "medium" | "difficult";

export interface PyqOption {
  label: string;
  text: string;
  diagram: string | null;
}

export interface PyqQuestion {
  uid: string;
  id: string;
  subject: string;
  chapter: string;
  topics: string[];
  type: "MCQ" | "MSQ" | "NAT";
  year: number;
  marks: string | null;
  page: number;
  question_latex: string;
  options: PyqOption[];
  diagrams: string[];
  answer?: string;
  solution_latex?: string;
  solution_diagrams?: string[];
  is_ec_session?: boolean;
  source?: "pyq" | "made-easy";
}

export interface IndexEntry {
  difficulty?: Difficulty;
  note?: string;
  bookmarked?: boolean;
  solved?: boolean;
  solvedCorrect?: boolean;
  updatedAt: string;
}

export type PyqIndexMap = Record<string, IndexEntry>;

export interface QuestionAttempt {
  uid: string;
  response: string; // e.g. "A", "A,C", "0.5", or ""
  markedForReview: boolean;
  visited: boolean;
  timeSpentSec: number;
  selfCorrect?: boolean | null; // used when answer key isn't parsed yet
}

export interface TestAttempt {
  id: string;
  title: string;
  createdAt: string;
  durationSec: number;
  timeUsedSec: number;
  questionUids: string[];
  responses: Record<string, QuestionAttempt>;
  score: number | null;
  maxScore: number;
}

export interface Profile {
  id: string;
  name: string;
  createdAt: string;
}

export interface ProfilesState {
  activeProfileId: string;
  profiles: Profile[];
}

export interface MadeEasyTest {
  id: string;
  year: string;
  num: number;
  title: string;
  category: string;
  questionCount: number;
  totalMarks: number;
  durationMinutes: number;
  subjects: string[];
  questions: PyqQuestion[];
}
