-- PHSS Staff Records (management only) — Supabase setup.
-- Run this once in the same Supabase project as the library: SQL Editor › New query › paste › Run.
-- It only adds new tables and functions; the library's tables are not touched.
--
-- How the records are protected:
--   * The records are encrypted in the browser with the management password before they are sent.
--     This database only ever holds the encrypted blob, so nobody can read it here, even in the dashboard.
--   * Only the management login (listed in staff_managers) can fetch or change that blob.
--     Library Admins and Librarians cannot see it, and the library cannot see the management login.

create table if not exists public.staff_managers (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_vault (
  id         int primary key default 1 check (id = 1),
  vault      jsonb not null,                 -- { salt, iter, iv, data }: encrypted in the browser
  version    bigint not null default 1,      -- goes up on every save; stops two computers overwriting each other
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create or replace function public.is_staff_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_managers where user_id = auth.uid());
$$;

-- Before signing in: has the management login been created yet?
create or replace function public.staff_is_set_up() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_managers);
$$;

-- The very first management login claims the site. After that, nobody else can.
create or replace function public.claim_staff_manager() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform pg_advisory_xact_lock(hashtext('phss-staff-claim'));
  if exists (select 1 from public.staff_managers) then raise exception 'Staff records are already set up.'; end if;
  insert into public.staff_managers (user_id) values (auth.uid());
end $$;

-- Save the encrypted records. p_version is the version the browser last loaded (0 = first save).
-- If someone else saved in between, it refuses with STAFF_CONFLICT so nothing is overwritten.
create or replace function public.save_staff_vault(p_vault jsonb, p_version bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare v bigint;
begin
  if not public.is_staff_manager() then raise exception 'Not allowed.'; end if;
  if p_vault is null or p_vault->>'data' is null then raise exception 'Nothing to save.'; end if;
  if p_version = 0 then
    insert into public.staff_vault (id, vault, version, updated_by) values (1, p_vault, 1, auth.uid())
      on conflict (id) do nothing returning version into v;
  else
    update public.staff_vault set vault = p_vault, version = version + 1, updated_at = now(), updated_by = auth.uid()
      where id = 1 and version = p_version returning version into v;
  end if;
  if v is null then raise exception 'STAFF_CONFLICT'; end if;
  return v;
end $$;

alter table public.staff_managers enable row level security;
alter table public.staff_vault enable row level security;

revoke all on public.staff_managers, public.staff_vault from anon;
grant select on public.staff_managers, public.staff_vault to authenticated;

drop policy if exists "manager sees own row" on public.staff_managers;
create policy "manager sees own row" on public.staff_managers for select to authenticated using (user_id = auth.uid());

drop policy if exists "managers read records" on public.staff_vault;
create policy "managers read records" on public.staff_vault for select to authenticated using (public.is_staff_manager());

revoke execute on function public.is_staff_manager(), public.staff_is_set_up(), public.claim_staff_manager(), public.save_staff_vault(jsonb, bigint) from public;
grant execute on function public.staff_is_set_up() to anon, authenticated;
grant execute on function public.is_staff_manager(), public.claim_staff_manager(), public.save_staff_vault(jsonb, bigint) to authenticated;
