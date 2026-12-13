-- Ojo Ciudadano · esquema para PostgreSQL propio (13+).
-- Se puede ejecutar varias veces, en una base vacía o en una copiada desde Supabase:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.sql

create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  totp_secret text,
  totp_activado boolean not null default false,
  totp_ultimo_paso bigint,               -- evita reutilizar un código ya usado
  created_at timestamptz not null default now()
);

create table if not exists public.puntos (
  id uuid primary key default gen_random_uuid(),
  categoria text not null default 'otro'
    check (categoria in ('hueco', 'obra_inconclusa', 'obra_en_ejecucion', 'alumbrado', 'otro')),
  nombre text check (nombre is null or char_length(nombre) between 1 and 120),
  descripcion text check (descripcion is null or char_length(descripcion) <= 1000),
  latitud numeric not null check (latitud between -90 and 90),
  longitud numeric not null check (longitud between -180 and 180),
  imagen_url text,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'verificado', 'rechazado')),
  verificado_por uuid,
  verificado_en timestamptz,
  nota_verificacion text check (nota_verificacion is null or char_length(nota_verificacion) <= 500),
  foto_verificacion_url text,
  created_at timestamptz not null default now(),
  check (estado <> 'verificado' or verificado_en is not null),
  constraint puntos_coordenadas_venezuela check (latitud between 0.5 and 16 and longitud between -73.6 and -59.5)
);

-- Restos de Supabase: la referencia a auth.users y RLS ya no aplican.
alter table public.puntos drop constraint if exists puntos_verificado_por_fkey;
alter table public.puntos disable row level security;

create index if not exists puntos_estado_idx on public.puntos (estado);
-- Una foto sirve para un solo reporte.
create unique index if not exists puntos_imagen_url_uniq on public.puntos (imagen_url);

create table if not exists public.reportes_limite (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.reportes_limite disable row level security;
create index if not exists reportes_limite_idx on public.reportes_limite (ip_hash, created_at);

create table if not exists public.contactos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  mensaje text not null check (char_length(mensaje) between 1 and 2000),
  created_at timestamptz not null default now()
);
alter table public.contactos disable row level security;
