import {
  extractVideoId,
  fetchDislikeData,
  injectDislikeCount,
  observeDislikeButton,
} from "../lib/ryd";

let currentVideoId: string | null = null;
let disconnectObserver: (() => void) | null = null;

function attachVoteListener(button: HTMLElement, videoId: string): void {
  if (button.dataset.ydlcVoteAttached === "1") return;
  button.dataset.ydlcVoteAttached = "1";
  button.addEventListener("click", () => {
    chrome.runtime.sendMessage({
      type: "ryd-vote",
      videoId,
      vote: -1 as const,
    });
  });
}

async function updateDislikes(videoId: string): Promise<void> {
  const data = await fetchDislikeData(videoId);
  if (!data || data.deleted) return;

  const button = document.querySelector<HTMLElement>(
    "ytd-menu-renderer ytd-toggle-button-renderer button[aria-label*='dislike' i], #top-level-buttons-computed ytd-toggle-button-renderer:nth-child(2) button",
  );

  if (button) {
    injectDislikeCount(button, data.dislikes);
    attachVoteListener(button, videoId);
  }
}

export function initDislikes(): void {
  const run = () => {
    const videoId = extractVideoId();
    if (!videoId || videoId === currentVideoId) return;

    currentVideoId = videoId;
    disconnectObserver?.();
    disconnectObserver = observeDislikeButton(() => {
      void updateDislikes(videoId);
    });
    void updateDislikes(videoId);
  };

  run();
  document.addEventListener("yt-navigate-finish", run);
}
