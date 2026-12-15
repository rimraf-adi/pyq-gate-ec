import fs from "fs/promises";
import path from "path";
import type { ProfilesState, PyqIndexMap, TestAttempt } from "@/types/pyq";

const DATA_DIR = path.join(process.cwd(), "data");
const PROFILES_REL = "data/profiles.json";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN?.trim() || "";
const GITHUB_REPO = process.env.GITHUB_REPO?.trim() || "rimraf-adi/pyq-gate-ec";
const GITHUB_BRANCH = process.env.GITHUB_BRANCH?.trim() || "main";

export function isGitHubStorageEnabled(): boolean {
  return Boolean(GITHUB_TOKEN && GITHUB_REPO);
}

export function getStorageInfo() {
  return {
    mode: isGitHubStorageEnabled() ? ("github" as const) : ("local" as const),
    repo: GITHUB_REPO,
    branch: GITHUB_BRANCH,
  };
}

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
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "profile"
  );
}

export function getProfileRelPaths(profileId: string): {
  indexRel: string;
  attemptsRel: string;
} {
  if (!profileId || profileId === "default") {
    return {
      indexRel: "data/index.json",
      attemptsRel: "data/attempts.json",
    };
  }
  const safeId = slugifyProfileId(profileId);
  return {
    indexRel: `data/profiles/${safeId}/index.json`,
    attemptsRel: `data/profiles/${safeId}/attempts.json`,
  };
}

async function githubGetFile(relPath: string): Promise<{ content: string; sha: string } | null> {
  const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/${relPath}?ref=${encodeURIComponent(
    GITHUB_BRANCH
  )}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`GitHub GET ${relPath} failed: ${res.status} ${await res.text()}`);
  }
  const data = (await res.json()) as { content: string; sha: string; encoding: string };
  const decoded = Buffer.from(data.content.replace(/\n/g, ""), "base64").toString("utf-8");
  return { content: decoded, sha: data.sha };
}

async function githubPutFile(relPath: string, content: string, message: string): Promise<void> {
  const url = `https://api.github.com/repos/${GITHUB_REPO}/contents/${relPath}`;
  const encoded = Buffer.from(content, "utf-8").toString("base64");

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await githubGetFile(relPath);
    const body: Record<string, string> = {
      message,
      content: encoded,
      branch: GITHUB_BRANCH,
    };
    if (existing?.sha) {
      body.sha = existing.sha;
    }

    const res = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify(body),
    });

    if (res.ok) return;
    if (res.status === 409 && attempt < 2) {
      continue; // SHA conflict, retry with fresh SHA
    }
    throw new Error(`GitHub PUT ${relPath} failed: ${res.status} ${await res.text()}`);
  }
}

async function readJsonFile<T>(relPath: string, fallback: T): Promise<T> {
  if (isGitHubStorageEnabled()) {
    try {
      const gh = await githubGetFile(relPath);
      if (gh) return JSON.parse(gh.content) as T;
    } catch (err) {
      console.error("GitHub read fallback to local:", err);
    }
  }
  try {
    const raw = await fs.readFile(path.join(process.cwd(), relPath), "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const writeQueues = new Map<string, Promise<void>>();

function enqueueWrite(key: string, fn: () => Promise<void>): Promise<void> {
  const prev = writeQueues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  writeQueues.set(key, next);
  return next;
}

async function writeJsonFile<T>(relPath: string, data: T, commitMessage: string): Promise<void> {
  const serialized = JSON.stringify(data, null, 2) + "\n";

  await enqueueWrite(relPath, async () => {
    // Always try atomic local fs write (temp file + rename)
    try {
      const abs = path.join(process.cwd(), relPath);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      const tmp = `${abs}.${process.pid}.${Date.now()}.tmp`;
      await fs.writeFile(tmp, serialized, "utf-8");
      await fs.rename(tmp, abs);
    } catch {
      // Expected on read-only deployed filesystems (e.g. Vercel)
    }

    // If GITHUB_TOKEN is configured, persist directly to GitHub repo
    if (isGitHubStorageEnabled()) {
      await githubPutFile(relPath, serialized, commitMessage);
    }
  });
}

export async function readProfilesState(): Promise<ProfilesState> {
  const parsed = await readJsonFile<ProfilesState>(PROFILES_REL, DEFAULT_STATE);
  if (!parsed.profiles || parsed.profiles.length === 0) return DEFAULT_STATE;
  return parsed;
}

export async function writeProfilesState(state: ProfilesState): Promise<void> {
  await writeJsonFile(PROFILES_REL, state, "chore: update profiles state");
}

export async function readProfileIndex(profileId: string): Promise<PyqIndexMap> {
  const { indexRel } = getProfileRelPaths(profileId);
  return readJsonFile<PyqIndexMap>(indexRel, {});
}

export async function writeProfileIndex(profileId: string, index: PyqIndexMap): Promise<void> {
  const { indexRel } = getProfileRelPaths(profileId);
  await writeJsonFile(indexRel, index, `chore: update difficulty index for ${profileId}`);
}

export async function readProfileAttempts(profileId: string): Promise<TestAttempt[]> {
  const { attemptsRel } = getProfileRelPaths(profileId);
  return readJsonFile<TestAttempt[]>(attemptsRel, []);
}

export async function writeProfileAttempts(
  profileId: string,
  attempts: TestAttempt[]
): Promise<void> {
  const { attemptsRel } = getProfileRelPaths(profileId);
  await writeJsonFile(attemptsRel, attempts, `chore: save test attempt for ${profileId}`);
}

void DATA_DIR;
