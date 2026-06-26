let pageScriptInjected = false;

export function ensurePageScript(): void {
  if (pageScriptInjected) return;
  const script = document.createElement("script");
  script.src = chrome.runtime.getURL("src/lib/yt-data-page.js");
  script.onload = () => script.remove();
  (document.head || document.documentElement).appendChild(script);
  pageScriptInjected = true;
}

export function checkCommentsDisabled(): Promise<boolean> {
  ensurePageScript();

  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      if (event.data?.source !== "ydlc-response") return;
      if (event.data.requestId !== requestId) return;

      window.removeEventListener("message", onMessage);
      resolve(Boolean(event.data.commentsDisabled));
    };

    window.addEventListener("message", onMessage);
    window.postMessage({ source: "ydlc-request", requestId }, "*");

    setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(commentsDisabledByDomFallback());
    }, 2000);
  });
}

function commentsDisabledByDomFallback(): boolean {
  const commentsRoot = document.querySelector("#comments");
  if (!commentsRoot) return false;

  const message = commentsRoot.querySelector("ytd-message-renderer #message");
  if (message?.textContent?.toLowerCase().includes("turned off")) {
    return true;
  }

  const hasSimplebox = commentsRoot.querySelector(
    "ytd-comment-simplebox-renderer",
  );
  const hasThreads = commentsRoot.querySelector("ytd-comment-thread-renderer");
  return !hasSimplebox && !hasThreads && Boolean(message);
}
