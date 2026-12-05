-- PHSS Library — Supabase database
-- Run this whole file once in your Supabase project: SQL Editor › New query › paste › Run.
-- It is safe to run again; it only creates what is missing and refreshes the rules.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- tables

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null unique,
  name        text not null default '',
  role        text not null check (role in ('Admin', 'Librarian')),
  must_change boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.library (
  id         int primary key default 1 check (id = 1),
  school     jsonb not null default '{"nameTa":"பள்ளப்பட்டி மேல்நிலைப் பள்ளி","nameEn":"Pallapatti Higher Secondary School","subtitle":"School Library"}',
  layout     jsonb not null default '{"rows":3,"cols":5,"places":10}',
  settings   jsonb not null default '{"loanDays":14}',
  photo      text,
  demo       boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.library (id) values (1) on conflict (id) do nothing;

create table if not exists public.books (
  id         text primary key,
  title      text not null,
  author     text not null default '',
  rate       numeric not null default 0,
  bought     text not null default '',
  cover      text not null default '#284B7A',
  slot       text not null unique,
  added      text not null default '',
  created_at timestamptz default now()
);

create table if not exists public.loans (
  id          text primary key,
  book_id     text not null,
  student     text not null,
  cls         text not null default '',
  issued      text not null,
  due         text not null,
  returned    text,
  issued_by   text not null default '',
  returned_by text,
  created_at  timestamptz default now()
);
-- Publisher and number of copies (added later; safe to run again on an existing library).
alter table public.books add column if not exists publisher text not null default '';
alter table public.books add column if not exists stock int not null default 1;
alter table public.books drop constraint if exists books_stock_positive;
alter table public.books add constraint books_stock_positive check (stock >= 1);

-- A book can be out with as many students as it has copies, and no more.
-- (This replaces the old rule of one student at a time.)
drop index if exists public.loans_one_open_per_book;
create or replace function public.loans_check_copies() returns trigger
language plpgsql security definer set search_path = public as $$
declare n_stock int; n_out int;
begin
  if new.returned is not null then return new; end if;
  -- Lock the book so two computers lending the last copy at once cannot both succeed.
  select stock into n_stock from public.books where id = new.book_id for update;
  if n_stock is null then return new; end if;
  select count(*) into n_out from public.loans where book_id = new.book_id and returned is null and id <> new.id;
  if n_out >= n_stock then raise exception 'LOANS_NO_COPY_LEFT'; end if;
  return new;
end;
$$;
drop trigger if exists loans_check_copies on public.loans;
create trigger loans_check_copies before insert or update of returned, book_id on public.loans
  for each row execute function public.loans_check_copies();

create or replace function public.books_check_stock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stock < (select count(*) from public.loans where book_id = new.id and returned is null) then
    raise exception 'BOOKS_STOCK_BELOW_OUT';
  end if;
  return new;
end;
$$;
drop trigger if exists books_check_stock on public.books;
create trigger books_check_stock before update of stock on public.books
  for each row execute function public.books_check_stock();

create table if not exists public.events (
  id         text primary key,
  at         text not null,
  type       text not null,
  book_id    text,
  title      text not null default '',
  slot       text not null default '',
  student    text not null default '',
  cls        text not null default '',
  by_name    text not null default '',
  from_slot  text,
  created_at timestamptz default now()
);
create index if not exists events_at_idx on public.events (at desc);

-- ---------------------------------------------------------------- helpers

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'Admin');
$$;

-- Never leave the library without an Admin.
create or replace function public.keep_one_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where role = 'Admin') then
    raise exception 'Keep at least one Admin.';
  end if;
  return null;
end;
$$;
drop trigger if exists keep_one_admin on public.profiles;
create constraint trigger keep_one_admin after update or delete on public.profiles
  deferrable initially deferred for each row execute function public.keep_one_admin();

-- ---------------------------------------------------------------- functions the website calls

-- Has the first Admin been created yet? (Shown on the sign-in screen.)
create or replace function public.library_is_set_up() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles);
$$;

-- The very first account to call this becomes the Admin. Refused once anyone exists.
create or replace function public.claim_first_admin(p_username text, p_name text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  perform pg_advisory_xact_lock(424242);
  if exists (select 1 from public.profiles) then raise exception 'The library is already set up.'; end if;
  insert into public.profiles (id, username, name, role, must_change)
  values (auth.uid(), lower(p_username), coalesce(nullif(p_name, ''), p_username), 'Admin', false);
end;
$$;

-- Called after someone changes their own password.
create or replace function public.mark_password_changed() returns void
language sql security definer set search_path = public as $$
  update public.profiles set must_change = false where id = auth.uid();
$$;

-- Admin gives another user a new starting password.
create or replace function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then raise exception 'Only an Admin can reset passwords.'; end if;
  if length(coalesce(p_password, '')) < 6 then raise exception 'Use at least 6 characters.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
  update public.profiles set must_change = true where id = p_user;
end;
$$;

-- Admin removes a user completely.
create or replace function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an Admin can remove users.'; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove yourself.'; end if;
  delete from auth.users where id = p_user;
end;
$$;

-- Admin replaces every book, loan and history entry at once (restore a backup, start fresh, sample data).
create or replace function public.replace_library_data(p_books jsonb, p_loans jsonb, p_events jsonb, p_demo boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only an Admin can replace the library data.'; end if;
  delete from public.events where true;
  delete from public.loans where true;
  delete from public.books where true;
  insert into public.books (id, title, author, publisher, stock, rate, bought, cover, slot, added)
    select x.id, x.title, coalesce(x.author, ''), coalesce(x.publisher, ''), greatest(coalesce(x.stock, 1), 1), coalesce(x.rate, 0), coalesce(x.bought, ''), coalesce(x.cover, '#284B7A'), x.slot, coalesce(x.added, '')
    from jsonb_to_recordset(coalesce(p_books, '[]')) as x(id text, title text, author text, publisher text, stock int, rate numeric, bought text, cover text, slot text, added text);
  insert into public.loans (id, book_id, student, cls, issued, due, returned, issued_by, returned_by)
    select x.id, x.book_id, x.student, coalesce(x.cls, ''), x.issued, x.due, x.returned, coalesce(x.issued_by, ''), x.returned_by
    from jsonb_to_recordset(coalesce(p_loans, '[]')) as x(id text, book_id text, student text, cls text, issued text, due text, returned text, issued_by text, returned_by text);
  insert into public.events (id, at, type, book_id, title, slot, student, cls, by_name, from_slot)
    select x.id, x.at, x.type, x.book_id, coalesce(x.title, ''), coalesce(x.slot, ''), coalesce(x.student, ''), coalesce(x.cls, ''), coalesce(x.by_name, ''), x.from_slot
    from jsonb_to_recordset(coalesce(p_events, '[]')) as x(id text, at text, type text, book_id text, title text, slot text, student text, cls text, by_name text, from_slot text);
  update public.library set demo = coalesce(p_demo, false), updated_at = now() where id = 1;
end;
$$;

revoke execute on function public.claim_first_admin(text, text), public.mark_password_changed(), public.admin_set_password(uuid, text),
  public.admin_delete_user(uuid), public.replace_library_data(jsonb, jsonb, jsonb, boolean) from anon, public;
grant execute on function public.claim_first_admin(text, text), public.mark_password_changed(), public.admin_set_password(uuid, text),
  public.admin_delete_user(uuid), public.replace_library_data(jsonb, jsonb, jsonb, boolean) to authenticated;
grant execute on function public.library_is_set_up() to anon, authenticated;

-- ---------------------------------------------------------------- table access for the website
-- New Supabase projects no longer open new tables to the website automatically, so grant exactly what it needs.
-- The row-level security rules below still decide which rows each person may read or change.

grant usage on schema public to anon, authenticated;
grant select on public.library to anon, authenticated;
grant update on public.library to authenticated;
grant select, insert, update, delete on public.profiles, public.books, public.loans, public.events to authenticated;
grant execute on function public.is_member(), public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------- who can see and change what

alter table public.profiles enable row level security;
alter table public.library  enable row level security;
alter table public.books    enable row level security;
alter table public.loans    enable row level security;
alter table public.events   enable row level security;

drop policy if exists "members read profiles" on public.profiles;
drop policy if exists "admins add profiles"   on public.profiles;
drop policy if exists "admins edit profiles"  on public.profiles;
drop policy if exists "admins remove profiles" on public.profiles;
create policy "members read profiles"  on public.profiles for select to authenticated using (public.is_member());
create policy "admins add profiles"    on public.profiles for insert to authenticated with check (public.is_admin());
create policy "admins edit profiles"   on public.profiles for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins remove profiles" on public.profiles for delete to authenticated using (public.is_admin());

-- The school name and photo are shown on the sign-in screen, so anyone may read them.
drop policy if exists "anyone reads library" on public.library;
drop policy if exists "admins edit library"  on public.library;
create policy "anyone reads library" on public.library for select to anon, authenticated using (true);
create policy "admins edit library"  on public.library for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "members read books"  on public.books;
drop policy if exists "admins add books"    on public.books;
drop policy if exists "admins edit books"   on public.books;
drop policy if exists "admins remove books" on public.books;
create policy "members read books"  on public.books for select to authenticated using (public.is_member());
create policy "admins add books"    on public.books for insert to authenticated with check (public.is_admin());
create policy "admins edit books"   on public.books for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins remove books" on public.books for delete to authenticated using (public.is_admin());

-- Librarians lend and take back books, so every member can add and update loans.
drop policy if exists "members read loans"  on public.loans;
drop policy if exists "members add loans"   on public.loans;
drop policy if exists "members edit loans"  on public.loans;
drop policy if exists "admins remove loans" on public.loans;
create policy "members read loans"  on public.loans for select to authenticated using (public.is_member());
create policy "members add loans"   on public.loans for insert to authenticated with check (public.is_member());
create policy "members edit loans"  on public.loans for update to authenticated using (public.is_member()) with check (public.is_member());
create policy "admins remove loans" on public.loans for delete to authenticated using (public.is_admin());

drop policy if exists "members read events"  on public.events;
drop policy if exists "members add events"   on public.events;
drop policy if exists "admins remove events" on public.events;
create policy "members read events"  on public.events for select to authenticated using (public.is_member());
create policy "members add events"   on public.events for insert to authenticated with check (public.is_member());
create policy "admins remove events" on public.events for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------- live updates between computers

do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['books', 'loans', 'events', 'library', 'profiles'] loop
      if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;
