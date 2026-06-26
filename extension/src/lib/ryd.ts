const RYD_API = "https://returnyoutubedislikeapi.com";

export interface RydVoteData {
  id: string;
  dateCreated: string;
  likes: number;
  rawLikes: number;
  dislikes: number;
  rawDislikes: number;
  rating: number;
  viewCount: number;
  deleted: boolean;
}

export function extractVideoId(url: string = location.href): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtube.com")) {
      if (parsed.pathname.startsWith("/watch")) {
        return parsed.searchParams.get("v");
      }
      if (parsed.pathname.startsWith("/shorts/")) {
        return parsed.pathname.split("/")[2] ?? null;
      }
      if (parsed.pathname.startsWith("/clip/")) {
        return parsed.searchParams.get("v");
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function formatCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(count);
}

export async function fetchDislikeData(
  videoId: string,
): Promise<RydVoteData | null> {
  try {
    const response = await fetch(
      `${RYD_API}/votes?videoId=${encodeURIComponent(videoId)}`,
    );
    if (!response.ok) return null;
    return (await response.json()) as RydVoteData;
  } catch {
    return null;
  }
}

export function findDislikeButton(): HTMLElement | null {
  const selectors = [
    "ytd-menu-renderer ytd-toggle-button-renderer button[aria-label*='dislike' i]",
    "#top-level-buttons-computed ytd-toggle-button-renderer:nth-child(2) button",
    "like-button-view-model + dislike-button-view-model button",
    "segmented-like-dislike-button-view-model yt-smartimation:nth-child(2) button",
    "ytd-watch-metadata #actions ytd-toggle-button-renderer:nth-of-type(2) button",
  ];

  for (const selector of selectors) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) return el;
  }
  return null;
}

export function injectDislikeCount(button: HTMLElement, count: number): void {
  const formatted = formatCount(count);
  button.setAttribute(
    "aria-label",
    `Dislike this video (${formatted} dislikes)`,
  );

  const textContainer =
    button.querySelector(".yt-spec-button-shape-next__button-text-content") ??
    button.querySelector("#text");

  if (textContainer) {
    textContainer.textContent = formatted;
  }
}

export function observeDislikeButton(
  callback: (button: HTMLElement) => void,
): () => void {
  let lastButton: HTMLElement | null = null;

  const check = () => {
    const button = findDislikeButton();
    if (button && button !== lastButton) {
      lastButton = button;
      callback(button);
    }
  };

  check();
  const observer = new MutationObserver(check);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
