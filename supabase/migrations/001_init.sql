-- Comments on videos with native comments disabled
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  video_id text not null,
  username text not null check (char_length(username) between 1 and 30),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists comments_video_id_created_at_idx
  on public.comments (video_id, created_at desc);

-- One vote per voter per comment
create table if not exists public.votes (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.comments(id) on delete cascade,
  voter_id text not null,
  vote smallint not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  unique (comment_id, voter_id)
);

create index if not exists votes_comment_id_idx on public.votes (comment_id);

-- Aggregated vote counts per comment
create or replace view public.comment_vote_summary as
select
  c.id as comment_id,
  coalesce(sum(v.vote) filter (where v.vote = 1), 0)::bigint as likes,
  coalesce(sum(v.vote) filter (where v.vote = -1), 0)::bigint as dislikes,
  coalesce(sum(v.vote), 0)::bigint as score
from public.comments c
left join public.votes v on v.comment_id = c.id
group by c.id;

-- Block URLs in comment bodies (server-side)
create or replace function public.reject_urls_in_comment()
returns trigger as $$
begin
  if new.body ~* '(https?://|www\.)' then
    raise exception 'URLs are not allowed in comments';
  end if;
  if new.body ~* '\.(com|org|net|io|co|me|tv|dev|app|xyz|info|biz|edu|gov)\b' then
    raise exception 'URLs are not allowed in comments';
  end if;
  if new.body ~* '(youtube\.com|youtu\.be)' then
    raise exception 'URLs are not allowed in comments';
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists comments_reject_urls on public.comments;
create trigger comments_reject_urls
  before insert or update on public.comments
  for each row execute function public.reject_urls_in_comment();

-- RLS
alter table public.comments enable row level security;
alter table public.votes enable row level security;

create policy "Anyone can read comments"
  on public.comments for select
  using (true);

create policy "Anyone can insert comments"
  on public.comments for insert
  with check (
    char_length(username) between 1 and 30
    and char_length(body) between 1 and 500
  );

create policy "Anyone can read votes"
  on public.votes for select
  using (true);

create policy "Anyone can insert votes"
  on public.votes for insert
  with check (vote in (-1, 1) and char_length(voter_id) > 0);

-- Grant access to anon role for REST API
grant usage on schema public to anon, authenticated;
grant select, insert on public.comments to anon, authenticated;
grant select, insert on public.votes to anon, authenticated;
grant select on public.comment_vote_summary to anon, authenticated;
