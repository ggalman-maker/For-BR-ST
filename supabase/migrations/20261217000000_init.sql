-- 청주교회 앱 기본 스키마
-- 읽기: 로그인한 회원 (교회 정보·주간 집회는 로그인 화면에도 보이도록 누구나)
-- 쓰기: 관리자(profiles.role = 'admin')만

-- 회원 정보 -------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '성도',
  provider text,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

-- 소셜 로그인으로 처음 가입하면 profiles 행을 자동으로 만듭니다.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, provider)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'name', ''),
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'nickname', ''),
      nullif(new.raw_user_meta_data->>'user_name', ''),
      '성도'
    ),
    new.raw_app_meta_data->>'provider'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- 교회 정보 (한 행만) ----------------------------------------------------
create table public.church (
  id int primary key default 1 check (id = 1),
  name text not null default '우리 교회',
  address text,
  tel text,
  email text
);

-- 주보 (매주 1개) ---------------------------------------------------------
create table public.bulletins (
  id bigint generated always as identity primary key,
  issue int,                          -- 제50호
  date date not null,                 -- 2026-12-13
  message_title text,                 -- 메시지 7 선택받고, 다루심받고, 파쇄됨
  verses jsonb not null default '[]', -- [{"ref":"롬 8:28","text":"..."}]
  outline text,                       -- 설교 개요
  created_at timestamptz not null default now()
);

-- 알려드립니다 (공지) -----------------------------------------------------
create table public.announcements (
  id bigint generated always as identity primary key,
  bulletin_id bigint references public.bulletins on delete set null,
  title text not null,
  body text,
  pinned boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

-- 주요 일정 ---------------------------------------------------------------
create table public.events (
  id bigint generated always as identity primary key,
  date date not null,
  end_date date,
  time time,
  title text not null,
  place text,
  created_at timestamptz not null default now()
);

-- 주간 집회 안내 ----------------------------------------------------------
create table public.meetings (
  id bigint generated always as identity primary key,
  name text not null,
  when_text text not null,  -- 주일 10:20
  place text,
  sort int not null default 10
);

-- 쿠팡 파트너스 추천 ------------------------------------------------------
create table public.shop_links (
  id bigint generated always as identity primary key,
  title text not null,
  url text not null check (url ~ '^https://'),
  category text,
  note text,
  created_at timestamptz not null default now()
);

-- 접근 규칙 (RLS) ---------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.church enable row level security;
alter table public.bulletins enable row level security;
alter table public.announcements enable row level security;
alter table public.events enable row level security;
alter table public.meetings enable row level security;
alter table public.shop_links enable row level security;

-- 회원: 본인 정보 읽기, 관리자는 전체 읽기 (역할 변경은 set_member_role 함수로)
create policy "본인 또는 관리자 읽기" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "본인 이름 수정" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- 일반 회원은 이름만 바꿀 수 있고 role은 못 바꿉니다.
revoke update on public.profiles from authenticated;
grant update (name) on public.profiles to authenticated;
create function public.set_member_role(target uuid, new_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '관리자만 바꿀 수 있습니다'; end if;
  if new_role not in ('member', 'admin') then raise exception '잘못된 역할'; end if;
  update public.profiles set role = new_role where id = target;
end $$;
revoke execute on function public.set_member_role(uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, text) to authenticated;

-- 교회 정보·주간 집회: 누구나 읽기
create policy "누구나 읽기" on public.church for select using (true);
create policy "누구나 읽기" on public.meetings for select using (true);

-- 나머지: 회원만 읽기
create policy "회원 읽기" on public.bulletins for select to authenticated using (true);
create policy "회원 읽기" on public.announcements for select to authenticated using (true);
create policy "회원 읽기" on public.events for select to authenticated using (true);
create policy "회원 읽기" on public.shop_links for select to authenticated using (true);

-- 쓰기: 관리자만
create policy "관리자 쓰기" on public.church for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자 쓰기" on public.bulletins for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자 쓰기" on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자 쓰기" on public.events for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자 쓰기" on public.meetings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "관리자 쓰기" on public.shop_links for all to authenticated using (public.is_admin()) with check (public.is_admin());
