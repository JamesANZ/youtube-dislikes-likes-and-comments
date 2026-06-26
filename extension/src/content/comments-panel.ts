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

const PANEL_ID = "ydlc-comments-panel";

let panelEl: HTMLElement | null = null;
let currentVideoId: string | null = null;

function formatRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function getCommentsContainer(): HTMLElement | null {
  return (
    document.querySelector("#comments #sections") ??
    document.querySelector("#comments")
  );
}

function ensurePanel(): HTMLElement {
  if (panelEl) return panelEl;

  panelEl = document.createElement("div");
  panelEl.id = PANEL_ID;
  panelEl.className = "ydlc-panel";
  panelEl.innerHTML = `
    <div class="ydlc-panel-header">
      <div>
        <div class="ydlc-panel-title">Extension Comments</div>
        <div class="ydlc-panel-badge">Comments are turned off on this video</div>
      </div>
      <button class="ydlc-panel-toggle" type="button" aria-label="Minimize panel">−</button>
    </div>
    <div class="ydlc-config-warning" hidden></div>
    <form class="ydlc-compose">
      <input type="text" name="username" placeholder="Username" maxlength="30" />
      <textarea name="body" placeholder="Add a comment..." maxlength="500"></textarea>
      <div class="ydlc-error" hidden></div>
      <button type="submit">Comment</button>
    </form>
    <div class="ydlc-comments"></div>
  `;

  const toggle = panelEl.querySelector<HTMLButtonElement>(".ydlc-panel-toggle");
  toggle?.addEventListener("click", () => {
    panelEl?.classList.toggle("minimized");
    if (toggle) {
      toggle.textContent = panelEl?.classList.contains("minimized") ? "+" : "−";
    }
  });

  const form = panelEl.querySelector<HTMLFormElement>(".ydlc-compose");
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    void handleSubmit(form);
  });

  return panelEl;
}

async function handleSubmit(form: HTMLFormElement): Promise<void> {
  const errorEl = form.querySelector<HTMLElement>(".ydlc-error");
  const submitBtn = form.querySelector<HTMLButtonElement>(
    "button[type='submit']",
  );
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
    bodyInput.value = "";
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
  item.className = "ydlc-comment";
  item.dataset.commentId = comment.id;

  const existingVote = await hasVoted(comment.id);
  const ratioText =
    comment.likedRatio !== null
      ? `${comment.likedRatio}% liked`
      : "No votes yet";

  item.innerHTML = `
    <div class="ydlc-comment-meta">
      <span class="ydlc-comment-username"></span>
      <span class="ydlc-comment-time"></span>
    </div>
    <div class="ydlc-comment-body"></div>
    <div class="ydlc-comment-actions">
      <button class="ydlc-vote-btn ydlc-like-btn" type="button">👍 <span class="ydlc-like-count">0</span></button>
      <button class="ydlc-vote-btn ydlc-dislike-btn" type="button">👎 <span class="ydlc-dislike-count">0</span></button>
      <span class="ydlc-ratio"></span>
    </div>
  `;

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

  const listEl = panelEl.querySelector(".ydlc-comments");
  if (!listEl) return;

  listEl.innerHTML = "";

  if (!isSupabaseConfigured()) return;

  try {
    const comments = await fetchComments(videoId);
    if (comments.length === 0) {
      listEl.innerHTML = `<div class="ydlc-empty">No comments yet. Be the first!</div>`;
      return;
    }

    for (const comment of comments) {
      listEl.appendChild(await renderCommentItem(comment));
    }
  } catch {
    listEl.innerHTML = `<div class="ydlc-error">Failed to load comments.</div>`;
  }
}

async function populateUsernameField(): Promise<void> {
  if (!panelEl) return;
  const usernameInput = panelEl.querySelector<HTMLInputElement>(
    "input[name='username']",
  );
  if (!usernameInput || usernameInput.value) return;
  usernameInput.value = await getUsername();
}

export async function showCommentsPanel(videoId: string): Promise<void> {
  const container = getCommentsContainer();
  if (!container) return;

  currentVideoId = videoId;
  const panel = ensurePanel();

  const warning = panel.querySelector<HTMLElement>(".ydlc-config-warning");
  if (warning) {
    if (!isSupabaseConfigured()) {
      warning.textContent =
        "Supabase is not configured. Comments are read-only until you set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and rebuild.";
      warning.hidden = false;
      const form = panel.querySelector<HTMLFormElement>(".ydlc-compose");
      form?.querySelector("button")?.setAttribute("disabled", "true");
    } else {
      warning.hidden = true;
      panel
        .querySelector<HTMLFormElement>(".ydlc-compose button")
        ?.removeAttribute("disabled");
    }
  }

  if (!panel.parentElement) {
    container.prepend(panel);
  }

  await populateUsernameField();
  await renderComments(videoId);
}

export function hideCommentsPanel(): void {
  currentVideoId = null;
  panelEl?.remove();
  panelEl = null;
}
