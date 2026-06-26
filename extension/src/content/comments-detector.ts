import { checkCommentsDisabled } from "../lib/yt-data";
import { extractVideoId } from "../lib/ryd";
import { showCommentsPanel, hideCommentsPanel } from "./comments-panel";

let lastVideoId: string | null = null;
let checking = false;

async function evaluateCommentsState(): Promise<void> {
  if (checking) return;
  checking = true;

  try {
    const videoId = extractVideoId();
    if (!videoId) {
      hideCommentsPanel();
      return;
    }

    lastVideoId = videoId;
    const disabled = await checkCommentsDisabled();

    if (disabled) {
      await showCommentsPanel(videoId);
    } else {
      hideCommentsPanel();
    }
  } finally {
    checking = false;
  }
}

export function initCommentsDetector(): void {
  void evaluateCommentsState();
  document.addEventListener("yt-navigate-finish", () => {
    void evaluateCommentsState();
  });

  const commentsRoot = document.querySelector("#comments");
  if (commentsRoot) {
    const observer = new MutationObserver(() => {
      const videoId = extractVideoId();
      if (videoId && videoId === lastVideoId) {
        void evaluateCommentsState();
      }
    });
    observer.observe(commentsRoot, { childList: true, subtree: true });
  }
}
