-- Baatchit initial schema. Hot tables have real columns and indexes; low-volume documents live in docs (jsonb).
CREATE TABLE IF NOT EXISTS users (
  id         text PRIMARY KEY,
  n          bigint NOT NULL,
  phone      text NOT NULL UNIQUE,
  role       text NOT NULL DEFAULT 'user',
  status     text NOT NULL DEFAULT 'active',
  data       jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tokens (
  token      text PRIMARY KEY,
  user_id    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tokens_user_idx ON tokens (user_id);
-- Append-only coin/diamond ledger: balance = sum(amount) per (user_id, currency).
CREATE TABLE IF NOT EXISTS ledger (
  id       text PRIMARY KEY,
  n        bigint NOT NULL,
  user_id  text NOT NULL,
  currency text NOT NULL,
  amount   numeric NOT NULL,
  reason   text NOT NULL,
  ref      text,
  ts       bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS ledger_user_idx ON ledger (user_id, currency);
CREATE TABLE IF NOT EXISTS messages (
  id      text PRIMARY KEY,
  n       bigint NOT NULL,
  from_id text NOT NULL,
  to_id   text NOT NULL,
  body    text NOT NULL,
  paid    boolean NOT NULL DEFAULT false,
  ts      bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_from_idx ON messages (from_id, ts);
CREATE INDEX IF NOT EXISTS messages_to_idx ON messages (to_id, ts);
CREATE TABLE IF NOT EXISTS follows (a text NOT NULL, b text NOT NULL, PRIMARY KEY (a, b));
CREATE TABLE IF NOT EXISTS friends (a text NOT NULL, b text NOT NULL, PRIMARY KEY (a, b));
CREATE TABLE IF NOT EXISTS blocks  (a text NOT NULL, b text NOT NULL, PRIMARY KEY (a, b));
-- Everything else (rooms, making rooms, dates, gifts, reports, actions, payouts, bookings, creators, KYC, daily claims, RJ applications, counters).
CREATE TABLE IF NOT EXISTS docs (
  coll       text NOT NULL,
  id         text NOT NULL,
  data       jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (coll, id)
);
