-- Mahalaxmi Boutiques — Supabase schema
-- Run this once in your Supabase project's SQL Editor.

-- ============================================================
-- contacts: messages submitted via the website's contact form
-- ============================================================
create table if not exists public.contacts (
  id          bigserial primary key,
  name        text        not null,
  email       text        not null,
  phone       text,
  message     text        not null,
  created_at  timestamptz not null default now()
);

create index if not exists contacts_created_at_idx
  on public.contacts (created_at desc);

-- ============================================================
-- orders: custom embroidery design submissions
-- ============================================================
create table if not exists public.orders (
  id              bigserial primary key,
  order_id        text        not null unique,
  name            text        not null,
  phone           text        not null,
  email           text,
  description     text        not null,
  fabric_type     text        not null,
  placement       text        not null,
  ai_enhancement  boolean     not null default false,
  design_path     text        not null,
  design_filename text        not null,
  status          text        not null default 'received',
  created_at      timestamptz not null default now()
);

create index if not exists orders_created_at_idx
  on public.orders (created_at desc);

-- ============================================================
-- products: admin-curated design catalogue shown on the homepage
-- ============================================================
create table if not exists public.products (
  id          bigserial primary key,
  image_url   text        not null,
  price       numeric     not null,
  created_at  timestamptz not null default now()
);

create index if not exists products_created_at_idx
  on public.products (created_at desc);

-- ============================================================
-- Row Level Security
-- The boutique server connects with the service_role key, which
-- bypasses RLS, so these tables are inaccessible to anonymous
-- callers by default. Enabling RLS makes that explicit.
-- ============================================================
alter table public.contacts enable row level security;
alter table public.orders   enable row level security;
alter table public.products enable row level security;
