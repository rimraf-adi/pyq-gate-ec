import fs from "fs/promises";
import path from "path";
import type { ProfilesState, PyqIndexMap, TestAttempt } from "@/types/pyq";

const DATA_DIR = path.join(process.cwd(), "data");
const PROFILES_PATH = path.join(DATA_DIR, "profiles.json");

const DEFAULT_STATE: ProfilesState = {
  activeProfileId: "default",
  profiles: [
    {
      id: "default",
      name: "Default",
      createdAt: new Date(0).toISOString(),
    },
  ],
};

export function slugifyProfileId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "profile";
}

export async function readProfilesState(): Promise<ProfilesState> {
  try {
    const raw = await fs.readFile(PROFILES_PATH, "utf-8");
    const parsed = JSON.parse(raw) as ProfilesState;
    if (!parsed.profiles || parsed.profiles.length === 0) return DEFAULT_STATE;
    return parsed;
  } catch {
    return DEFAULT_STATE;
  }
}

export async function writeProfilesState(state: ProfilesState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(PROFILES_PATH, JSON.stringify(state, null, 2), "utf-8");
}

export function getProfileDataPaths(profileId: string): {
  indexPath: string;
  attemptsPath: string;
} {
  if (!profileId || profileId === "default") {
    return {
      indexPath: path.join(DATA_DIR, "index.json"),
      attemptsPath: path.join(DATA_DIR, "attempts.json"),
    };
  }
  const safeId = slugifyProfileId(profileId);
  return {
    indexPath: path.join(DATA_DIR, "profiles", safeId, "index.json"),
    attemptsPath: path.join(DATA_DIR, "profiles", safeId, "attempts.json"),
  };
}

export async function readProfileIndex(profileId: string): Promise<PyqIndexMap> {
  const { indexPath } = getProfileDataPaths(profileId);
  try {
    const raw = await fs.readFile(indexPath, "utf-8");
    return JSON.parse(raw) as PyqIndexMap;
  } catch {
    return {};
  }
}

export async function writeProfileIndex(profileId: string, index: PyqIndexMap): Promise<void> {
  const { indexPath } = getProfileDataPaths(profileId);
  await fs.mkdir(path.dirname(indexPath), { recursive: true });
  await fs.writeFile(indexPath, JSON.stringify(index, null, 2), "utf-8");
}

export async function readProfileAttempts(profileId: string): Promise<TestAttempt[]> {
  const { attemptsPath } = getProfileDataPaths(profileId);
  try {
    const raw = await fs.readFile(attemptsPath, "utf-8");
    return JSON.parse(raw) as TestAttempt[];
  } catch {
    return [];
  }
}

export async function writeProfileAttempts(profileId: string, attempts: TestAttempt[]): Promise<void> {
  const { attemptsPath } = getProfileDataPaths(profileId);
  await fs.mkdir(path.dirname(attemptsPath), { recursive: true });
  await fs.writeFile(attemptsPath, JSON.stringify(attempts, null, 2), "utf-8");
}
