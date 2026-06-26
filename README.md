# YouTube Dislikes + Shared Comments

A Chrome extension that restores YouTube dislike counts and adds a shared comment panel on videos where native comments are disabled.

## Features

- **Dislike restoration** — Fetches dislike counts from the [Return YouTube Dislike](https://returnyoutubedislikeapi.com) API and injects them into the YouTube UI. User dislike clicks are optionally submitted to help crowdsource data.
- **Comment-disabled detection** — Detects when YouTube has turned off comments and automatically shows an extension comment panel in the comments area.
- **Shared comments** — Comments are stored in Supabase so all extension users can see and post on the same videos.
- **Likes / dislikes on extension comments** — Each user can vote once per comment. Votes are stored in Supabase; your local vote state is cached in `chrome.storage.local` to prevent duplicate clicks.
- **No URLs in comments** — URL patterns are blocked client-side and server-side, similar to YouTube.

## Roadmap

**Planned:** Voice/sound-clip comments (upload short audio clips alongside or instead of text). Not implemented in v1.

## Attribution

Dislike data is provided by [Return YouTube Dislike](https://returnyoutubedislike.com). Please credit them if you fork or redistribute this project.

## Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project (free tier is fine)

## Supabase setup

1. Create a new Supabase project.
2. Open the SQL editor and run the migration in [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql).
3. Copy your project URL and anon public key from **Project Settings → API**.

The migration creates:

- `comments` — shared comments per video
- `votes` — one vote per voter per comment
- `comment_vote_summary` — view for like/dislike counts
- RLS policies for anonymous read/insert
- A trigger that rejects URLs in comment bodies

## Extension setup

1. Copy the environment file:

   ```bash
   cp .env.example extension/.env
   ```

2. Edit `extension/.env` with your Supabase credentials:

   ```
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

3. Install dependencies and build:

   ```bash
   cd extension
   npm install
   npm run build
   ```

4. Load the extension in Chrome:
   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked**
   - Select the `extension/dist` folder

5. Set your default username via the extension options page (right-click the extension icon → Options).

## Development

```bash
cd extension
npm run dev
```

Load `extension/dist` as an unpacked extension. Vite will rebuild on file changes; reload the extension and refresh YouTube to pick up updates.

## How it works

### Dislikes

The content script reads the current `videoId`, calls the Return YouTube Dislike API, and injects the formatted count into the dislike button. A `MutationObserver` re-applies the count when YouTube re-renders the player UI.

### Comments

When `ytInitialData` shows no comment continuation token (or the DOM displays "Comments are turned off"), the extension injects a panel into `#comments`. Users post with a free-form username and comment body. Votes use a locally generated `voterId` UUID; the backend enforces one vote per `(comment_id, voter_id)`.

### URL filtering

Comments are rejected if they contain `http://`, `https://`, `www.`, common TLDs, or `youtube.com` / `youtu.be` patterns.

## Limitations (v1)

- Usernames are honor-system only (no authentication).
- No moderation, reporting, or deletion UI.
- No rate limiting beyond database constraints.
- Supabase anon key is embedded in the extension (protected by RLS; never ship the service role key).

## Project structure

```
extension/           Chrome extension (Vite + TypeScript)
supabase/            Database migration
.env.example         Environment variable template
```

## License

MIT
