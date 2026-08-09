-- ============================================================
-- SearchYourParty — Esquema de discotecas y eventos (Fase 2)
-- Ejecutar en Supabase: SQL Editor → pegar → Run
-- ============================================================

-- Tabla de discotecas (reemplaza a VENUES de data.js)
create table if not exists venues (
  id text primary key,                    -- mismo slug que usábamos, ej. "apolo"
  name text not null,
  city text not null,
  region text not null,
  zone text not null,
  address text default '',
  phone text default '',
  email text default '',
  photo_permission text default 'Pendiente',
  capacity text default 'Por confirmar',
  hours text default 'Por confirmar',
  rating numeric default 0,
  reviews integer default 0,
  min_age integer default 18,
  official_url text default '#',
  description text default '',
  hero text default '',
  gallery jsonb default '[]'::jsonb,
  logo text default null,
  social jsonb default '{"instagram":"#","tiktok":"#","facebook":"#","spotify":"#"}'::jsonb,
  real_photos boolean default false,

  -- Campos nuevos para la actualización automática
  source_type text default 'manual',      -- 'manual' | 'fourvenues' | 'own_website'
  fourvenues_slug text default null,      -- ej. "otto-zutz" (sin la URL completa)
  own_events_url text default null,       -- si el propio local publica agenda en su web
  last_scraped_at timestamptz default null,
  scrape_status text default null,        -- 'ok' | 'error' | null (aún no se ha intentado)

  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Tabla de eventos (reemplaza a EVENTS de data.js)
create table if not exists events (
  id text primary key,                    -- id único estable, ej. hash de venue+fecha+nombre
  venue_id text references venues(id) on delete cascade,
  name text not null,
  genre text default 'Comercial',
  date date not null,
  start_time text default '',
  end_time text default '',
  price numeric default 0,
  img text default '',

  -- de dónde vino este evento concreto
  source text default 'manual',           -- 'manual' | 'fourvenues'
  source_event_url text default null,

  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Un evento no debería duplicarse si el scraper lo vuelve a leer
create unique index if not exists events_dedupe
  on events (venue_id, name, date);

-- Índices para las consultas que ya hace la web (filtrar por ciudad/zona/fecha)
create index if not exists venues_city_idx on venues (city);
create index if not exists venues_region_idx on venues (region);
create index if not exists events_date_idx on events (date);
create index if not exists events_venue_idx on events (venue_id);

-- Lectura pública (igual que favorites/profiles, solo lectura para todo el mundo)
alter table venues enable row level security;
alter table events enable row level security;

create policy "Cualquiera puede leer discotecas"
  on venues for select
  using (true);

create policy "Cualquiera puede leer eventos"
  on events for select
  using (true);

-- Solo el propio backend (service role) puede escribir — nunca el navegador del usuario
-- (no se crea policy de insert/update/delete para el rol "anon" a propósito)
