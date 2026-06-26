(function () {
  function findCommentsSectionState(data) {
    const contents =
      data?.contents?.twoColumnWatchNextResults?.results?.results?.contents;
    if (!Array.isArray(contents)) return "unknown";

    for (const item of contents) {
      const section = item?.itemSectionRenderer;
      if (!section) continue;

      const id = section.sectionIdentifier ?? section.targetId;
      if (id !== "comment-item-section" && id !== "comments-section") continue;

      const sectionContents = section.contents;
      if (!Array.isArray(sectionContents)) return "disabled";

      for (const content of sectionContents) {
        const token =
          content?.continuationItemRenderer?.continuationEndpoint
            ?.continuationCommand?.token;
        if (typeof token === "string") return "enabled";
      }

      return "disabled";
    }

    return "unknown";
  }

  function commentsDisabledByDom() {
    const commentsRoot = document.querySelector("#comments");
    if (!commentsRoot) return false;

    const message = commentsRoot.querySelector("ytd-message-renderer #message");
    if (message?.textContent?.toLowerCase().includes("turned off")) {
      return true;
    }

    const hasSimplebox = commentsRoot.querySelector(
      "ytd-comment-simplebox-renderer",
    );
    const hasThreads = commentsRoot.querySelector(
      "ytd-comment-thread-renderer",
    );
    if (!hasSimplebox && !hasThreads && message) {
      return true;
    }

    return false;
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== "ydlc-request")
      return;

    const state = findCommentsSectionState(window.ytInitialData);
    let commentsDisabled = false;

    if (state === "enabled") {
      commentsDisabled = false;
    } else if (state === "disabled") {
      commentsDisabled = true;
    } else {
      commentsDisabled = commentsDisabledByDom();
    }

    window.postMessage(
      {
        source: "ydlc-response",
        requestId: event.data.requestId,
        commentsDisabled,
        state,
      },
      "*",
    );
  });
})();
