import { getUsername } from "../lib/storage";
import { isSupabaseConfigured } from "../lib/comments-api";

const usernameEl = document.getElementById("username") as HTMLElement;
const supabaseStatus = document.getElementById(
  "supabase-status",
) as HTMLElement;
const openOptions = document.getElementById(
  "open-options",
) as HTMLAnchorElement;

openOptions.addEventListener("click", (event) => {
  event.preventDefault();
  chrome.runtime.openOptionsPage();
});

async function load(): Promise<void> {
  const username = await getUsername();
  usernameEl.textContent = username || "Not set";

  if (isSupabaseConfigured()) {
    supabaseStatus.textContent = "Shared comments: configured";
  } else {
    supabaseStatus.textContent = "Shared comments: Supabase not configured";
  }
}

void load();
