-- Shared daily sheet. One row per Toronto date, written by the server
-- after a single Grok pass. Unowned: no user_id. Visitors can read it;
-- they cannot replace or delete it.
create table if not exists daily_cards (
  card_date date primary key,
  source text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
