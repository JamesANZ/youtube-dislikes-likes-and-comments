const RYD_API = "https://returnyoutubedislikeapi.com";

interface RydMessage {
  type: "ryd-vote";
  videoId: string;
  vote: 1 | -1;
}

async function getRydUserId(): Promise<string> {
  const result = await chrome.storage.local.get("rydUserId");
  if (result.rydUserId && typeof result.rydUserId === "string") {
    return result.rydUserId;
  }
  const rydUserId = crypto.randomUUID();
  await chrome.storage.local.set({ rydUserId });
  return rydUserId;
}

async function registerRydUser(userId: string): Promise<void> {
  await fetch(
    `${RYD_API}/puzzle/registration?userId=${encodeURIComponent(userId)}`,
    {
      method: "GET",
    },
  );
}

async function submitRydVote(videoId: string, vote: 1 | -1): Promise<void> {
  const userId = await getRydUserId();
  await registerRydUser(userId);

  const voteResponse = await fetch(`${RYD_API}/interact/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ videoId, userId, value: vote }),
  });

  if (!voteResponse.ok) return;

  const voteData = (await voteResponse.json()) as { solution?: string };
  if (!voteData.solution) return;

  await fetch(`${RYD_API}/interact/confirmVote`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      videoId,
      userId,
      value: vote,
      solution: voteData.solution,
    }),
  });
}

chrome.runtime.onMessage.addListener(
  (message: RydMessage, _sender, sendResponse) => {
    if (message.type === "ryd-vote") {
      submitRydVote(message.videoId, message.vote)
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
  },
);

chrome.runtime.onInstalled.addListener(async () => {
  const local = await chrome.storage.local.get(["voterId", "rydUserId"]);
  const updates: Record<string, string> = {};
  if (!local.voterId) updates.voterId = crypto.randomUUID();
  if (!local.rydUserId) updates.rydUserId = crypto.randomUUID();
  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }
});
