-- Adda Dei Supabase schema: anonymous matchmaking queue, matches, and reports.

-- Temporary matchmaking waiting list (no direct client access).
create table if not exists public.waiting (
  user_id uuid primary key references auth.users(id) on delete cascade,
  scope text not null check (scope in ('world', 'bd')),
  country text,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

-- Paired 1-to-1 rooms created by find_match (no direct client access).
create table if not exists public.matches (
  room_id uuid primary key default gen_random_uuid(),
  user_a uuid not null,
  user_b uuid not null,
  a_claimed boolean not null default false,
  b_claimed boolean not null default false,
  created_at timestamptz not null default now()
);

-- Safety reports submitted by authenticated anonymous users (up to last 50 messages).
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid(),
  room_id uuid not null,
  reason text not null check (char_length(reason) <= 40),
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security on all three tables.
alter table public.waiting enable row level security;
alter table public.matches enable row level security;
alter table public.reports enable row level security;

-- Only policy: authenticated users may insert their own reports.
create policy reports_insert_own
  on public.reports
  for insert
  to authenticated
  with check (reporter = auth.uid());

-- Atomically claim an existing match, pair with the oldest compatible waiter, or upsert into waiting.
create or replace function public.find_match(p_scope text, p_country text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_country text := case
    when p_country is not null and upper(trim(p_country)) ~ '^[A-Z]{2}$'
      then upper(trim(p_country))
    else null
  end;
  v_room_id uuid;
  v_is_a boolean;
  v_partner_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_scope is null or p_scope not in ('world', 'bd') then
    raise exception 'Invalid match scope';
  end if;

  -- Serialize matchmaking so two users can never be paired twice.
  perform pg_advisory_xact_lock(724918203419);

  -- Return an unclaimed match created in the last 2 minutes for this user and mark their side claimed.
  select m.room_id, (m.user_a = v_uid)
    into v_room_id, v_is_a
  from public.matches m
  where m.created_at > now() - interval '2 minutes'
    and (
      (m.user_a = v_uid and m.a_claimed = false)
      or (m.user_b = v_uid and m.b_claimed = false)
    )
  order by m.created_at asc
  limit 1;

  if v_room_id is not null then
    if v_is_a then
      update public.matches set a_claimed = true where room_id = v_room_id;
    else
      update public.matches set b_claimed = true where room_id = v_room_id;
    end if;
    return v_room_id;
  end if;

  -- Remove stale waiting entries and old match records.
  delete from public.waiting where last_seen < now() - interval '15 seconds';
  delete from public.matches where created_at < now() - interval '1 day';

  -- Pair with the oldest compatible waiting user.
  select w.user_id
    into v_partner_id
  from public.waiting w
  where w.user_id <> v_uid
    and (p_scope <> 'bd' or w.country = 'BD')
    and (w.scope <> 'bd' or v_country = 'BD')
  order by w.created_at asc
  limit 1;

  if v_partner_id is not null then
    delete from public.waiting where user_id in (v_partner_id, v_uid);

    insert into public.matches (user_a, user_b, a_claimed, b_claimed)
    values (v_partner_id, v_uid, false, true)
    returning room_id into v_room_id;

    return v_room_id;
  end if;

  -- Otherwise add or refresh this user in waiting, preserving created_at.
  insert into public.waiting (user_id, scope, country, created_at, last_seen)
  values (v_uid, p_scope, v_country, now(), now())
  on conflict (user_id) do update
    set scope = excluded.scope,
        country = excluded.country,
        last_seen = now();

  return null;
end;
$$;

-- Remove the calling user from the waiting list.
create or replace function public.cancel_wait()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;

  delete from public.waiting where user_id = auth.uid();
end;
$$;

-- Restrict RPC execution to authenticated users only.
revoke execute on function public.find_match(text, text) from public, anon;
grant execute on function public.find_match(text, text) to authenticated;

revoke execute on function public.cancel_wait() from public, anon;
grant execute on function public.cancel_wait() to authenticated;
