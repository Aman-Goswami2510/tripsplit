-- TripSplit Schema Migration
-- Tables, indexes, constraints, RLS, Realtime, and Storage

create extension if not exists "pgcrypto";

-- Helper: generate unambiguous 6-char join code (no 0/O, 1/I/L)
create or replace function public.generate_join_code()
returns text
language plpgsql
as $$
declare
  chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  end loop;
  return result;
end;
$$;

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 1 and 60),
  avatar_color text not null default '#0d9488',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Trips
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  origin text not null check (char_length(trim(origin)) between 1 and 120),
  destination text not null check (char_length(trim(destination)) between 1 and 120),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  base_currency text not null default 'INR' check (base_currency in ('INR','USD','EUR','GBP','AED','JPY')),
  join_code text not null unique default public.generate_join_code(),
  status text not null default 'active' check (status in ('active','closed')),
  closed_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  version integer not null default 1
);

-- 3. Members
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 60),
  role text not null default 'member' check (role in ('admin','member')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  is_demo boolean not null default false,
  unique (trip_id, user_id)
);

-- 4. Stops
create table if not exists public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null check (char_length(trim(name)) between 1 and 160),
  lat double precision,
  lng double precision,
  arrival_at timestamptz,
  departure_at timestamptz,
  stay_minutes integer check (stay_minutes is null or stay_minutes >= 0),
  notes text default '',
  arrive_mode text check (arrive_mode is null or arrive_mode in ('car','bus','train','flight','bike','walk')),
  version integer not null default 1
);

create index if not exists idx_stops_trip_pos on public.stops(trip_id, position);

-- 5. Expenses
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  amount_minor bigint not null check (amount_minor > 0),
  category text not null check (category in ('stay','food','transport','activities','shopping','other')),
  expense_at timestamptz not null default now(),
  paid_by uuid not null references public.members(id) on delete restrict,
  split_type text not null check (split_type in ('equal','exact','percent','shares')),
  is_fixed boolean not null default false,
  status text not null default 'confirmed' check (status in ('planned','confirmed')),
  stop_id uuid references public.stops(id) on delete set null,
  notes text default '',
  receipt_path text,
  created_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  version integer not null default 1
);

create index if not exists idx_expenses_trip_at on public.expenses(trip_id, expense_at);

-- 6. Expense Participants
create table if not exists public.expense_participants (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete cascade,
  share_minor bigint not null check (share_minor >= 0),
  explicit_override boolean not null default false,
  primary key (expense_id, member_id)
);

-- 7. Settlements
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  from_member uuid not null references public.members(id) on delete cascade,
  to_member uuid not null references public.members(id) on delete cascade,
  amount_minor bigint not null check (amount_minor > 0),
  settled boolean not null default false,
  settled_at timestamptz
);

create index if not exists idx_settlements_trip on public.settlements(trip_id);

-- 8. Activity Log
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  actor_member_id uuid references public.members(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_trip_created on public.activity_log(trip_id, created_at desc);

-- 9. AI Stop Suggestions Cache
create table if not exists public.stop_suggestions_cache (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid references public.trips(id) on delete cascade,
  stop_name text not null,
  suggestions jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_suggestions_stop on public.stop_suggestions_cache(lower(stop_name), created_at desc);

-- Helper membership functions for RLS (SECURITY DEFINER to avoid recursion)
create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where trip_id = p_trip_id and user_id = auth.uid()
  );
$$;

create or replace function public.is_trip_admin(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where trip_id = p_trip_id and user_id = auth.uid() and role = 'admin'
  );
$$;

create or replace function public.is_trip_active(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.trips
    where id = p_trip_id and status = 'active'
  );
$$;

-- Enable RLS on every table
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.members enable row level security;
alter table public.stops enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_participants enable row level security;
alter table public.settlements enable row level security;
alter table public.activity_log enable row level security;
alter table public.stop_suggestions_cache enable row level security;

-- Profiles policies
create policy "profiles_select_own_or_shared" on public.profiles
  for select using (
    id = auth.uid() or exists (
      select 1 from public.members m1
      join public.members m2 on m1.trip_id = m2.trip_id
      where m1.user_id = auth.uid() and m2.user_id = profiles.id
    )
  );
create policy "profiles_insert_own" on public.profiles
  for insert with check (id = auth.uid());
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid());

-- Trips policies
create policy "trips_select_member" on public.trips
  for select using (public.is_trip_member(id));
create policy "trips_insert_auth" on public.trips
  for insert with check (auth.uid() is not null and created_by = auth.uid());
create policy "trips_update_admin_active" on public.trips
  for update using (public.is_trip_admin(id) and status = 'active');

-- Members policies
create policy "members_select_trip" on public.members
  for select using (public.is_trip_member(trip_id));
create policy "members_update_admin" on public.members
  for update using (public.is_trip_admin(trip_id) and public.is_trip_active(trip_id));

-- Stops policies
create policy "stops_select_member" on public.stops
  for select using (public.is_trip_member(trip_id));
create policy "stops_insert_member_active" on public.stops
  for insert with check (public.is_trip_member(trip_id) and public.is_trip_active(trip_id));
create policy "stops_update_member_active" on public.stops
  for update using (public.is_trip_member(trip_id) and public.is_trip_active(trip_id));
create policy "stops_delete_member_active" on public.stops
  for delete using (public.is_trip_member(trip_id) and public.is_trip_active(trip_id));

-- Expenses policies
create policy "expenses_select_member" on public.expenses
  for select using (public.is_trip_member(trip_id));
create policy "expenses_insert_member_active" on public.expenses
  for insert with check (public.is_trip_member(trip_id) and public.is_trip_active(trip_id));
create policy "expenses_update_owner_or_admin" on public.expenses
  for update using (
    public.is_trip_active(trip_id)
    and (created_by = auth.uid() or public.is_trip_admin(trip_id))
  );
create policy "expenses_delete_owner_or_admin" on public.expenses
  for delete using (
    public.is_trip_active(trip_id)
    and (created_by = auth.uid() or public.is_trip_admin(trip_id))
  );

-- Expense participants policies
create policy "ep_select_member" on public.expense_participants
  for select using (
    exists (select 1 from public.expenses e where e.id = expense_id and public.is_trip_member(e.trip_id))
  );

-- Settlements policies
create policy "settlements_select_member" on public.settlements
  for select using (public.is_trip_member(trip_id));
create policy "settlements_update_member" on public.settlements
  for update using (public.is_trip_member(trip_id));

-- Activity log policies
create policy "activity_select_member" on public.activity_log
  for select using (public.is_trip_member(trip_id));
create policy "activity_insert_member" on public.activity_log
  for insert with check (public.is_trip_member(trip_id));

-- Suggestions cache policies
create policy "suggestions_select_member" on public.stop_suggestions_cache
  for select using (trip_id is null or public.is_trip_member(trip_id));
create policy "suggestions_insert_auth" on public.stop_suggestions_cache
  for insert with check (auth.uid() is not null);

-- Realtime publication
do $$
begin
  alter publication supabase_realtime add table public.trips;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.members;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.stops;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.expenses;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.expense_participants;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.settlements;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.activity_log;
exception when duplicate_object then null;
end $$;

-- Storage bucket for receipts (private, member-only)
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy "receipts_member_read" on storage.objects
  for select using (
    bucket_id = 'receipts'
    and auth.uid() is not null
    and public.is_trip_member((storage.foldername(name))[1]::uuid)
  );

create policy "receipts_member_insert" on storage.objects
  for insert with check (
    bucket_id = 'receipts'
    and auth.uid() is not null
    and public.is_trip_member((storage.foldername(name))[1]::uuid)
  );
