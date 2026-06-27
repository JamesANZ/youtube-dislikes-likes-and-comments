import {
  fetchComments,
  isSupabaseConfigured,
  postComment,
  postVote,
  type CommentWithVotes,
} from "../lib/comments-api";
import {
  getUsername,
  getVoterId,
  hasVoted,
  setUsername,
  setVote,
} from "../lib/storage";
import { validateCommentBody, validateUsername } from "../lib/url-filter";

const ROOT_ID = "ydlc-comments-root";

let panelEl: HTMLElement | null = null;
let commentsHost: HTMLElement | null = null;
let currentVideoId: string | null = null;

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function avatarInitial(username: string): string {
  const trimmed = username.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : "?";
}

function getCommentsHost(): HTMLElement | null {
  return document.querySelector("ytd-comments");
}

function mountPoint(host: HTMLElement): HTMLElement {
  return host.querySelector("#sections") ?? host;
}

function ensurePanel(): HTMLElement {
  if (panelEl) return panelEl;

  panelEl = document.createElement("div");
  panelEl.id = ROOT_ID;
  panelEl.className = "ydlc-comments-root";
  panelEl.innerHTML = `
    <div class="ydlc-comments-header">
      <h2 class="ydlc-comments-title">
        <span class="ydlc-comments-count">0</span> Comments
      </h2>
      <span class="ydlc-comments-notice">Native comments are turned off — extension comments below</span>
    </div>
    <div class="ydlc-config-warning" hidden></div>
    <form class="ydlc-simplebox">
      <div class="ydlc-simplebox-avatar" aria-hidden="true">?</div>
      <div class="ydlc-simplebox-fields">
        <input
          type="text"
          name="username"
          class="ydlc-username-input"
          placeholder="Your username"
          maxlength="30"
          autocomplete="off"
        />
        <div class="ydlc-input-shell">
          <textarea
            name="body"
            class="ydlc-comment-input"
            placeholder="Add a comment..."
            maxlength="500"
            rows="1"
          ></textarea>
        </div>
        <div class="ydlc-simplebox-actions" hidden>
          <button type="button" class="ydlc-cancel-btn">Cancel</button>
          <button type="submit" class="ydlc-submit-btn">Comment</button>
        </div>
        <div class="ydlc-error" hidden></div>
      </div>
    </form>
    <div class="ydlc-comment-threads"></div>
  `;

  const form = panelEl.querySelector<HTMLFormElement>(".ydlc-simplebox")!;
  const usernameInput = form.querySelector<HTMLInputElement>(
    "input[name='username']",
  )!;
  const bodyInput = form.querySelector<HTMLTextAreaElement>(
    "textarea[name='body']",
  )!;
  const avatar = form.querySelector<HTMLElement>(".ydlc-simplebox-avatar")!;
  const actions = form.querySelector<HTMLElement>(".ydlc-simplebox-actions")!;
  const cancelBtn = form.querySelector<HTMLButtonElement>(".ydlc-cancel-btn")!;

  const syncAvatar = () => {
    avatar.textContent = avatarInitial(usernameInput.value);
  };

  const showActions = () => {
    actions.hidden = false;
    form.classList.add("ydlc-simplebox-active");
    bodyInput.rows = 3;
  };

  const hideActions = () => {
    actions.hidden = true;
    form.classList.remove("ydlc-simplebox-active");
    bodyInput.rows = 1;
    bodyInput.value = "";
    const errorEl = form.querySelector<HTMLElement>(".ydlc-error");
    if (errorEl) errorEl.hidden = true;
  };

  usernameInput.addEventListener("input", syncAvatar);
  bodyInput.addEventListener("focus", showActions);
  bodyInput.addEventListener("input", () => {
    if (bodyInput.value.trim()) showActions();
  });
  cancelBtn.addEventListener("click", hideActions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void handleSubmit(form, hideActions);
  });

  return panelEl;
}

function updateCommentCount(count: number): void {
  const countEl = panelEl?.querySelector<HTMLElement>(".ydlc-comments-count");
  if (countEl) countEl.textContent = String(count);
}

async function handleSubmit(
  form: HTMLFormElement,
  resetForm: () => void,
): Promise<void> {
  const errorEl = form.querySelector<HTMLElement>(".ydlc-error");
  const submitBtn = form.querySelector<HTMLButtonElement>(".ydlc-submit-btn");
  const usernameInput = form.querySelector<HTMLInputElement>(
    "input[name='username']",
  );
  const bodyInput = form.querySelector<HTMLTextAreaElement>(
    "textarea[name='body']",
  );

  if (!errorEl || !submitBtn || !usernameInput || !bodyInput || !currentVideoId)
    return;

  const username = usernameInput.value.trim();
  const body = bodyInput.value.trim();

  const usernameError = validateUsername(username);
  const bodyError = validateCommentBody(body);
  const error = usernameError ?? bodyError;

  if (error) {
    errorEl.textContent = error;
    errorEl.hidden = false;
    return;
  }

  errorEl.hidden = true;
  submitBtn.disabled = true;

  try {
    await postComment(currentVideoId, username, body);
    await setUsername(username);
    resetForm();
    await renderComments(currentVideoId);
  } catch (err) {
    errorEl.textContent =
      err instanceof Error ? err.message : "Failed to post comment.";
    errorEl.hidden = false;
  } finally {
    submitBtn.disabled = false;
  }
}

async function renderCommentItem(
  comment: CommentWithVotes,
): Promise<HTMLElement> {
  const item = document.createElement("div");
  item.className = "ydlc-comment-thread";
  item.dataset.commentId = comment.id;

  const existingVote = await hasVoted(comment.id);
  const ratioText =
    comment.likedRatio !== null
      ? `${comment.likedRatio}% liked`
      : "No votes yet";

  item.innerHTML = `
    <div class="ydlc-thread-avatar" aria-hidden="true"></div>
    <div class="ydlc-thread-main">
      <div class="ydlc-comment-meta">
        <span class="ydlc-comment-username"></span>
        <span class="ydlc-comment-time"></span>
      </div>
      <div class="ydlc-comment-body"></div>
      <div class="ydlc-comment-actions">
        <button class="ydlc-vote-btn ydlc-like-btn" type="button" aria-label="Like">
          <span class="ydlc-vote-icon">👍</span>
          <span class="ydlc-like-count">0</span>
        </button>
        <button class="ydlc-vote-btn ydlc-dislike-btn" type="button" aria-label="Dislike">
          <span class="ydlc-vote-icon">👎</span>
          <span class="ydlc-dislike-count">0</span>
        </button>
        <span class="ydlc-ratio"></span>
      </div>
    </div>
  `;

  item.querySelector(".ydlc-thread-avatar")!.textContent = avatarInitial(
    comment.username,
  );
  item.querySelector(".ydlc-comment-username")!.textContent = comment.username;
  item.querySelector(".ydlc-comment-time")!.textContent = formatRelativeTime(
    comment.created_at,
  );
  item.querySelector(".ydlc-comment-body")!.textContent = comment.body;
  item.querySelector(".ydlc-like-count")!.textContent = String(comment.likes);
  item.querySelector(".ydlc-dislike-count")!.textContent = String(
    comment.dislikes,
  );
  item.querySelector(".ydlc-ratio")!.textContent = ratioText;

  const likeBtn = item.querySelector<HTMLButtonElement>(".ydlc-like-btn")!;
  const dislikeBtn =
    item.querySelector<HTMLButtonElement>(".ydlc-dislike-btn")!;

  if (existingVote === 1) {
    likeBtn.classList.add("active-like");
    likeBtn.disabled = true;
    dislikeBtn.disabled = true;
  } else if (existingVote === -1) {
    dislikeBtn.classList.add("active-dislike");
    likeBtn.disabled = true;
    dislikeBtn.disabled = true;
  }

  likeBtn.addEventListener("click", () => void handleVote(comment.id, 1, item));
  dislikeBtn.addEventListener(
    "click",
    () => void handleVote(comment.id, -1, item),
  );

  return item;
}

async function handleVote(
  commentId: string,
  vote: 1 | -1,
  item: HTMLElement,
): Promise<void> {
  const likeBtn = item.querySelector<HTMLButtonElement>(".ydlc-like-btn")!;
  const dislikeBtn =
    item.querySelector<HTMLButtonElement>(".ydlc-dislike-btn")!;

  if (likeBtn.disabled || dislikeBtn.disabled) return;

  try {
    const voterId = await getVoterId();
    await postVote(commentId, voterId, vote);
    await setVote(commentId, vote);
    likeBtn.disabled = true;
    dislikeBtn.disabled = true;
    if (vote === 1) likeBtn.classList.add("active-like");
    if (vote === -1) dislikeBtn.classList.add("active-dislike");

    if (currentVideoId) {
      await renderComments(currentVideoId);
    }
  } catch (err) {
    const ratio = item.querySelector(".ydlc-ratio");
    if (ratio) {
      ratio.textContent = err instanceof Error ? err.message : "Vote failed.";
    }
  }
}

async function renderComments(videoId: string): Promise<void> {
  if (!panelEl) return;

  const listEl = panelEl.querySelector(".ydlc-comment-threads");
  if (!listEl) return;

  listEl.innerHTML = "";

  if (!isSupabaseConfigured()) {
    updateCommentCount(0);
    return;
  }

  try {
    const comments = await fetchComments(videoId);
    updateCommentCount(comments.length);

    if (comments.length === 0) {
      listEl.innerHTML = `<div class="ydlc-empty">No comments yet. Be the first to comment.</div>`;
      return;
    }

    for (const comment of comments) {
      listEl.appendChild(await renderCommentItem(comment));
    }
  } catch {
    updateCommentCount(0);
    listEl.innerHTML = `<div class="ydlc-error">Failed to load comments.</div>`;
  }
}

async function populateUsernameField(): Promise<void> {
  if (!panelEl) return;
  const usernameInput = panelEl.querySelector<HTMLInputElement>(
    "input[name='username']",
  );
  const avatar = panelEl.querySelector<HTMLElement>(".ydlc-simplebox-avatar");
  if (!usernameInput || usernameInput.value) return;

  const username = await getUsername();
  usernameInput.value = username;
  if (avatar) avatar.textContent = avatarInitial(username);
}

function activateHost(host: HTMLElement, panel: HTMLElement): void {
  host.classList.add("ydlc-active");

  if (!panel.isConnected) {
    const anchor = mountPoint(host);
    anchor.insertAdjacentElement("beforebegin", panel);
  }
}

function deactivateHost(host: HTMLElement | null): void {
  host?.classList.remove("ydlc-active");
}

export async function showCommentsPanel(videoId: string): Promise<void> {
  const host = getCommentsHost();
  if (!host) return;

  commentsHost = host;
  currentVideoId = videoId;
  const panel = ensurePanel();

  const warning = panel.querySelector<HTMLElement>(".ydlc-config-warning");
  if (warning) {
    if (!isSupabaseConfigured()) {
      warning.textContent =
        "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild.";
      warning.hidden = false;
      panel
        .querySelector<HTMLFormElement>(".ydlc-simplebox")
        ?.querySelector(".ydlc-submit-btn")
        ?.setAttribute("disabled", "true");
    } else {
      warning.hidden = true;
      panel
        .querySelector<HTMLButtonElement>(".ydlc-submit-btn")
        ?.removeAttribute("disabled");
    }
  }

  activateHost(host, panel);
  await populateUsernameField();
  await renderComments(videoId);
}

export function hideCommentsPanel(): void {
  currentVideoId = null;
  deactivateHost(commentsHost);
  commentsHost = null;
  panelEl?.remove();
  panelEl = null;
}
