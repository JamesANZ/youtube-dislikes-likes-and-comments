export interface Comment {
  id: string;
  video_id: string;
  username: string;
  body: string;
  created_at: string;
}

export interface CommentVoteSummary {
  comment_id: string;
  likes: number;
  dislikes: number;
  score: number;
}

export interface CommentWithVotes extends Comment {
  likes: number;
  dislikes: number;
  likedRatio: number | null;
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

function getHeaders(): HeadersInit {
  return {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${supabaseAnonKey}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
}

function isConfigured(): boolean {
  return Boolean(
    supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes("your-project") &&
    !supabaseAnonKey.includes("your-anon-key"),
  );
}

export function isSupabaseConfigured(): boolean {
  return isConfigured();
}

export async function fetchComments(
  videoId: string,
): Promise<CommentWithVotes[]> {
  if (!isConfigured()) return [];

  const commentsUrl = `${supabaseUrl}/rest/v1/comments?video_id=eq.${encodeURIComponent(videoId)}&order=created_at.desc`;
  const commentsResponse = await fetch(commentsUrl, { headers: getHeaders() });
  if (!commentsResponse.ok) {
    throw new Error("Failed to load comments.");
  }

  const comments = (await commentsResponse.json()) as Comment[];
  if (comments.length === 0) return [];

  const ids = comments.map((c) => c.id).join(",");
  const summaryUrl = `${supabaseUrl}/rest/v1/comment_vote_summary?comment_id=in.(${ids})`;
  const summaryResponse = await fetch(summaryUrl, { headers: getHeaders() });
  const summaries = summaryResponse.ok
    ? ((await summaryResponse.json()) as CommentVoteSummary[])
    : [];

  const summaryMap = new Map(summaries.map((s) => [s.comment_id, s]));

  return comments.map((comment) => {
    const summary = summaryMap.get(comment.id);
    const likes = Number(summary?.likes ?? 0);
    const dislikes = Number(summary?.dislikes ?? 0);
    const total = likes + dislikes;
    return {
      ...comment,
      likes,
      dislikes,
      likedRatio: total > 0 ? Math.round((likes / total) * 100) : null,
    };
  });
}

export async function postComment(
  videoId: string,
  username: string,
  body: string,
): Promise<Comment> {
  if (!isConfigured()) {
    throw new Error(
      "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
    );
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/comments`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ video_id: videoId, username, body }),
  });

  if (!response.ok) {
    const text = await response.text();
    if (text.includes("URLs are not allowed")) {
      throw new Error("URLs are not allowed in comments.");
    }
    throw new Error("Failed to post comment.");
  }

  const rows = (await response.json()) as Comment[];
  return rows[0];
}

export async function postVote(
  commentId: string,
  voterId: string,
  vote: 1 | -1,
): Promise<void> {
  if (!isConfigured()) {
    throw new Error("Supabase is not configured.");
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/votes`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ comment_id: commentId, voter_id: voterId, vote }),
  });

  if (response.status === 409) {
    throw new Error("You have already voted on this comment.");
  }
  if (!response.ok) {
    throw new Error("Failed to submit vote.");
  }
}
