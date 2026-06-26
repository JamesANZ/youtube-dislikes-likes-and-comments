export interface StorageData {
  voterId?: string;
  rydUserId?: string;
  voteMap?: Record<string, 1 | -1>;
  username?: string;
}

const LOCAL_KEYS = ["voterId", "rydUserId", "voteMap"] as const;
const SYNC_KEYS = ["username"] as const;

function generateId(): string {
  return crypto.randomUUID();
}

export async function getVoterId(): Promise<string> {
  const result = await chrome.storage.local.get("voterId");
  if (result.voterId && typeof result.voterId === "string") {
    return result.voterId;
  }
  const voterId = generateId();
  await chrome.storage.local.set({ voterId });
  return voterId;
}

export async function getRydUserId(): Promise<string> {
  const result = await chrome.storage.local.get("rydUserId");
  if (result.rydUserId && typeof result.rydUserId === "string") {
    return result.rydUserId;
  }
  const rydUserId = generateId();
  await chrome.storage.local.set({ rydUserId });
  return rydUserId;
}

export async function getVoteMap(): Promise<Record<string, 1 | -1>> {
  const result = await chrome.storage.local.get("voteMap");
  return (result.voteMap as Record<string, 1 | -1>) ?? {};
}

export async function setVote(commentId: string, vote: 1 | -1): Promise<void> {
  const voteMap = await getVoteMap();
  voteMap[commentId] = vote;
  await chrome.storage.local.set({ voteMap });
}

export async function getUsername(): Promise<string> {
  const result = await chrome.storage.sync.get("username");
  return typeof result.username === "string" ? result.username : "";
}

export async function setUsername(username: string): Promise<void> {
  await chrome.storage.sync.set({ username: username.trim() });
}

export async function hasVoted(commentId: string): Promise<1 | -1 | null> {
  const voteMap = await getVoteMap();
  return voteMap[commentId] ?? null;
}
