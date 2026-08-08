-- SearchYourParty — esquema de base de datos para Supabase
-- Pegar en SQL Editor y ejecutar una sola vez.

-- Perfil de cada usuario (vinculado a la cuenta de autenticación de Supabase)
create table profiles (
  id uuid references auth.users on delete cascade primary key,
  nombre text,
  apellidos text,
  birthdate date,
  avatar_url text,
  consent boolean default false,
  created_at timestamp with time zone default now()
);

alter table profiles enable row level security;

create policy "Los usuarios ven su propio perfil"
  on profiles for select using (auth.uid() = id);
create policy "Los usuarios crean su propio perfil"
  on profiles for insert with check (auth.uid() = id);
create policy "Los usuarios actualizan su propio perfil"
  on profiles for update using (auth.uid() = id);

-- Discotecas favoritas de cada usuario
create table favorites (
  user_id uuid references auth.users on delete cascade,
  venue_id text not null,
  created_at timestamp with time zone default now(),
  primary key (user_id, venue_id)
);

alter table favorites enable row level security;

create policy "Los usuarios ven sus propios favoritos"
  on favorites for select using (auth.uid() = user_id);
create policy "Los usuarios agregan sus propios favoritos"
  on favorites for insert with check (auth.uid() = user_id);
create policy "Los usuarios borran sus propios favoritos"
  on favorites for delete using (auth.uid() = user_id);
