const URL_PATTERNS = [
  /https?:\/\//i,
  /\bwww\./i,
  /\b[a-z0-9-]+\.(com|org|net|io|co|me|tv|dev|app|xyz|info|biz|edu|gov)\b/i,
  /\byoutube\.com\b/i,
  /\byoutu\.be\b/i,
];

export function containsUrl(text: string): boolean {
  return URL_PATTERNS.some((pattern) => pattern.test(text));
}

export function validateCommentBody(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) {
    return "Comment cannot be empty.";
  }
  if (trimmed.length > 500) {
    return "Comment must be 500 characters or fewer.";
  }
  if (containsUrl(trimmed)) {
    return "URLs are not allowed in comments.";
  }
  return null;
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (!trimmed) {
    return "Username cannot be empty.";
  }
  if (trimmed.length > 30) {
    return "Username must be 30 characters or fewer.";
  }
  return null;
}
