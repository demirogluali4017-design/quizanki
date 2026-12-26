-- Migration 11: Idempotent review history and atomic daily activity totals.
-- Run in Supabase SQL Editor after migration_10_readings.sql.

create table if not exists public.review_events (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null unique,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  rating smallint not null check (rating in (1, 2, 3, 5)),
  reviewed_at timestamp with time zone not null default now(),
  new_word boolean not null default false
);

create index if not exists idx_review_events_card_reviewed_at
  on public.review_events (card_id, reviewed_at desc);

create index if not exists idx_review_events_reviewed_at
  on public.review_events (reviewed_at desc);

alter table public.review_events enable row level security;

drop policy if exists "Sahip okuyabilir (review_events)" on public.review_events;
create policy "Sahip okuyabilir (review_events)"
  on public.review_events for select to authenticated
  using (public.is_owner());

revoke all on public.review_events from anon, authenticated;
grant select on public.review_events to authenticated;

create or replace function public.record_review_event(
  p_event_id uuid,
  p_card_id uuid,
  p_rating smallint,
  p_new_word boolean
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_event_id uuid;
  event_date date := (now() at time zone 'UTC')::date;
begin
  if not public.is_owner() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;

  if p_rating not in (1, 2, 3, 5) then
    raise exception 'Invalid review rating' using errcode = '22023';
  end if;

  insert into public.review_events (event_id, card_id, rating, new_word)
  values (p_event_id, p_card_id, p_rating, coalesce(p_new_word, false))
  on conflict (event_id) do nothing
  returning id into inserted_event_id;

  if inserted_event_id is null then
    return false;
  end if;

  insert into public.daily_activity (activity_date, reviews_done, new_words_done)
  values (event_date, 1, case when p_new_word then 1 else 0 end)
  on conflict (activity_date) do update
    set reviews_done = public.daily_activity.reviews_done + 1,
        new_words_done = public.daily_activity.new_words_done
          + case when p_new_word then 1 else 0 end;

  return true;
end;
$$;

revoke all on function public.record_review_event(uuid, uuid, smallint, boolean) from public, anon;
grant execute on function public.record_review_event(uuid, uuid, smallint, boolean) to authenticated;
