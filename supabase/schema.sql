-- TD Media Academy: schema, roles and row-level security
-- Team-only library: public sign-up is disabled in Auth settings; members are invited.

create extension if not exists pgcrypto;

-- Profiles: one row per auth user, role admin | member
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'member' check (role in ('admin', 'member')),
  created_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  group_name text not null default 'General',
  icon text not null default 'book',
  description text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  slug text unique not null,
  title text not null,
  summary text not null default '',
  body text not null default '',
  media jsonb not null default '[]'::jsonb,       -- [{url, label}]
  resources jsonb not null default '[]'::jsonb,   -- [{label, url}]
  language text not null default 'ro' check (language in ('ro', 'en')),
  status text not null default 'published' check (status in ('published', 'draft', 'planned')),
  duration_min int,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lessons_category_idx on public.lessons(category_id, sort);

create table if not exists public.progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  completed_at timestamptz,
  saved boolean not null default false,
  last_opened_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- Helpers
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists categories_touch on public.categories;
create trigger categories_touch before update on public.categories for each row execute function public.touch_updated_at();
drop trigger if exists lessons_touch on public.lessons;
create trigger lessons_touch before update on public.lessons for each row execute function public.touch_updated_at();

-- New auth user -> profile. The first user ever becomes admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
          case when exists (select 1 from public.profiles where role = 'admin') then 'member' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Backfill profiles for users who already exist (the first becomes admin)
insert into public.profiles (id, email, full_name, role)
select u.id, u.email, coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name'),
       case when row_number() over (order by u.created_at) = 1 and not exists (select 1 from public.profiles where role = 'admin') then 'admin' else 'member' end
from auth.users u
on conflict (id) do nothing;

-- Row-level security
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.lessons enable row level security;
alter table public.progress enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles admin write" on public.profiles;
create policy "profiles admin write" on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "categories read" on public.categories;
create policy "categories read" on public.categories for select to authenticated using (true);
drop policy if exists "categories admin write" on public.categories;
create policy "categories admin write" on public.categories for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "lessons read" on public.lessons;
create policy "lessons read" on public.lessons for select to authenticated using (status <> 'draft' or public.is_admin());
drop policy if exists "lessons admin write" on public.lessons;
create policy "lessons admin write" on public.lessons for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "progress own" on public.progress;
create policy "progress own" on public.progress for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- API grants (anon gets nothing; signed-in users go through RLS)
revoke all on public.profiles, public.categories, public.lessons, public.progress from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.categories, public.lessons, public.progress to authenticated;
grant execute on function public.is_admin() to authenticated;
