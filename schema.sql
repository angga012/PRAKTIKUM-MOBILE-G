-- =========================================================
-- SKEMA DATABASE SUPABASE - APLIKASI PENYEWAAN ALAT
-- Akun Admin Bawaan Aplikasi:
--   Email    : admin@sewaalat.com
--   Password : admin123
--
-- Catatan:
--   Setiap bagian dibungkus dalam transaksi pendek (begin/commit)
--   agar aman di-Copy All & Paste berulang kali di Supabase SQL
--   Editor tanpa menahan lock antar-tabel dan menghindari deadlock.
-- =========================================================

-- =========================================================
-- 1. TABEL PROFIL USER, HELPER ADMIN & TRIGGER AUTH
-- =========================================================
begin;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  name text not null default '',
  status text not null default 'Mahasiswa',
  campus text not null default '',
  kabupaten text not null default '',
  kecamatan text not null default '',
  kelurahan text not null default '',
  alamat_detail text not null default '',
  avatar_url text,
  expo_push_token text,
  role text not null default 'user' check (role in ('admin', 'user')),
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'name'
  ) then
    alter table public.profiles add column name text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'status'
  ) then
    alter table public.profiles add column status text not null default 'Mahasiswa';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'campus'
  ) then
    alter table public.profiles add column campus text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'kabupaten'
  ) then
    alter table public.profiles add column kabupaten text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'kecamatan'
  ) then
    alter table public.profiles add column kecamatan text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'kelurahan'
  ) then
    alter table public.profiles add column kelurahan text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'alamat_detail'
  ) then
    alter table public.profiles add column alamat_detail text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'avatar_url'
  ) then
    alter table public.profiles add column avatar_url text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'expo_push_token'
  ) then
    alter table public.profiles add column expo_push_token text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'role'
  ) then
    alter table public.profiles add column role text not null default 'user';
  end if;
end $$;

-- Fungsi Helper Cek Admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and (role = 'admin' or lower(email) = 'admin@sewaalat.com')
  )
  or lower(coalesce(auth.jwt() ->> 'email', '')) = 'admin@sewaalat.com'
  or coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

-- Pastikan role Supabase dapat menjalankan fungsi yang dipakai oleh RLS.
grant usage on schema public to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- Trigger Otomatis Isi Tabel Profiles Saat User Register
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (
    id, email, name, status, campus, kabupaten, kecamatan, kelurahan, alamat_detail, avatar_url, role
  )
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'status', 'Mahasiswa'),
    coalesce(new.raw_user_meta_data ->> 'campus', ''),
    coalesce(new.raw_user_meta_data ->> 'kabupaten', ''),
    coalesce(new.raw_user_meta_data ->> 'kecamatan', ''),
    coalesce(new.raw_user_meta_data ->> 'kelurahan', ''),
    coalesce(new.raw_user_meta_data ->> 'alamat_detail', ''),
    new.raw_user_meta_data ->> 'avatar_url',
    case
      when lower(coalesce(new.email, '')) = 'admin@sewaalat.com'
        or coalesce(new.raw_app_meta_data ->> 'role', '') = 'admin'
      then 'admin'
      else 'user'
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'auth'
      and c.relname = 'users'
      and t.tgname = 'on_auth_user_created'
      and not t.tgisinternal
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row execute procedure public.handle_new_user();
  end if;
end $$;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'profiles' and not c.relrowsecurity
  ) then
    alter table public.profiles enable row level security;
  end if;
end $$;

drop policy if exists "User melihat profil sendiri atau admin lihat semua" on public.profiles;
create policy "User melihat profil sendiri atau admin lihat semua"
  on public.profiles for select
  to authenticated
  using (
    auth.uid() = id
    or public.is_admin()
    or role = 'admin'
    or lower(email) = 'admin@sewaalat.com'
  );

drop policy if exists "User membuat profil sendiri" on public.profiles;
create policy "User membuat profil sendiri"
  on public.profiles for insert
  to authenticated
  with check (
    auth.uid() = id
    and (
      role = 'user'
      or lower(email) = 'admin@sewaalat.com'
      or public.is_admin()
    )
  );

drop policy if exists "User memperbarui profil sendiri" on public.profiles;
create policy "User memperbarui profil sendiri"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

grant select, insert, update on public.profiles to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'profiles' and c.relreplident <> 'd'
  ) then
    alter table public.profiles replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;

commit;

-- =========================================================
-- 2. TABEL KATALOG ALAT
-- =========================================================
begin;

create table if not exists public.alat (
  id bigint generated by default as identity primary key,
  nama text not null,
  kategori text not null default 'Peralatan Kerja',
  harga_sewa integer not null check (harga_sewa > 0),
  stok integer not null default 0 check (stok >= 0),
  deskripsi text not null default '',
  gambar text not null,
  created_at timestamptz not null default now()
);

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'alat' and not c.relrowsecurity
  ) then
    alter table public.alat enable row level security;
  end if;
end $$;

drop policy if exists "Authenticated user dapat membaca alat" on public.alat;
drop policy if exists "Semua user dapat membaca alat" on public.alat;
create policy "Semua user dapat membaca alat"
  on public.alat for select
  to anon, authenticated
  using (true);

drop policy if exists "Hanya admin kelola alat" on public.alat;
create policy "Hanya admin kelola alat"
  on public.alat for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.alat to anon, authenticated;
grant insert, update, delete on public.alat to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'alat' and c.relreplident <> 'd'
  ) then
    alter table public.alat replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'alat'
  ) then
    alter publication supabase_realtime add table public.alat;
  end if;
end $$;

commit;

-- =========================================================
-- 3. TABEL PESANAN SEWA & TRIGGER STOK ALAT
-- =========================================================
begin;

create table if not exists public.pesanan_sewa (
  id bigint generated by default as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  alat_id bigint references public.alat (id) on delete set null,
  alat_nama text not null,
  alat_gambar text not null,
  penyewa_nama text not null,
  penyewa_email text not null,
  jumlah integer not null check (jumlah >= 1),
  hari integer not null check (hari >= 1),
  total_harga integer not null check (total_harga >= 0),
  bukti_bayar text,
  status text not null default 'Menunggu Verifikasi'
    check (status in ('Menunggu Verifikasi', 'Disewa', 'Selesai', 'Ditolak')),
  created_at timestamptz not null default now()
);

create index if not exists idx_pesanan_sewa_user_alat
  on public.pesanan_sewa (user_id, alat_id);

create index if not exists idx_pesanan_sewa_email_lower
  on public.pesanan_sewa (lower(penyewa_email));

-- Trigger Otomatis Kurangi & Kembalikan Stok Alat Saat Pesanan Dibuat / Ditolak / Selesai
create or replace function public.check_alat_stock_before_pesanan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  current_stok integer;
begin
  if new.alat_id is not null then
    select stok into current_stok
    from public.alat
    where id = new.alat_id
    for update;

    if current_stok is null then
      raise exception 'Alat tidak ditemukan di katalog.';
    end if;

    if current_stok < new.jumlah then
      raise exception 'Stok alat tidak mencukupi (tersisa % unit).', current_stok;
    end if;
  end if;
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'pesanan_sewa'
      and t.tgname = 'trg_check_alat_stock_before_pesanan'
      and not t.tgisinternal
  ) then
    create trigger trg_check_alat_stock_before_pesanan
      before insert on public.pesanan_sewa
      for each row execute procedure public.check_alat_stock_before_pesanan();
  end if;
end $$;

create or replace function public.sync_alat_stock_after_pesanan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.alat_id is not null then
      update public.alat
      set stok = greatest(0, stok - new.jumlah)
      where id = new.alat_id;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if new.alat_id is not null
      and old.status in ('Menunggu Verifikasi', 'Disewa')
      and new.status in ('Ditolak', 'Selesai')
    then
      update public.alat
      set stok = stok + new.jumlah
      where id = new.alat_id;
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if old.alat_id is not null
      and old.status in ('Menunggu Verifikasi', 'Disewa')
    then
      update public.alat
      set stok = stok + old.jumlah
      where id = old.alat_id;
    end if;
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_sync_alat_stock_after_pesanan on public.pesanan_sewa;
create trigger trg_sync_alat_stock_after_pesanan
  after insert or update of status or delete on public.pesanan_sewa
  for each row execute procedure public.sync_alat_stock_after_pesanan();

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'pesanan_sewa' and not c.relrowsecurity
  ) then
    alter table public.pesanan_sewa enable row level security;
  end if;
end $$;

drop policy if exists "User lihat pesanan sendiri dan admin lihat semua" on public.pesanan_sewa;
create policy "User lihat pesanan sendiri dan admin lihat semua"
  on public.pesanan_sewa for select
  to authenticated
  using (
    auth.uid() = user_id
    or public.is_admin()
    or lower(penyewa_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "User dapat mengajukan sewa" on public.pesanan_sewa;
create policy "User dapat mengajukan sewa"
  on public.pesanan_sewa for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Hanya admin ubah status pesanan" on public.pesanan_sewa;
create policy "Hanya admin ubah status pesanan"
  on public.pesanan_sewa for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Hanya admin hapus pesanan" on public.pesanan_sewa;
create policy "Hanya admin hapus pesanan"
  on public.pesanan_sewa for delete
  to authenticated
  using (public.is_admin());

grant select, insert, update, delete on public.pesanan_sewa to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'pesanan_sewa' and c.relreplident <> 'd'
  ) then
    alter table public.pesanan_sewa replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pesanan_sewa'
  ) then
    alter publication supabase_realtime add table public.pesanan_sewa;
  end if;
end $$;

commit;

-- =========================================================
-- 4. TABEL PENGATURAN PEMBAYARAN (QRIS)
-- =========================================================
begin;

create table if not exists public.pengaturan_pembayaran (
  id integer primary key default 1 check (id = 1),
  qris_image text,
  updated_at timestamptz not null default now()
);

insert into public.pengaturan_pembayaran (id, qris_image)
values (1, null)
on conflict (id) do nothing;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'pengaturan_pembayaran' and not c.relrowsecurity
  ) then
    alter table public.pengaturan_pembayaran enable row level security;
  end if;
end $$;

drop policy if exists "Semua user login dapat melihat QRIS" on public.pengaturan_pembayaran;
drop policy if exists "Semua user dapat melihat QRIS" on public.pengaturan_pembayaran;
create policy "Semua user dapat melihat QRIS"
  on public.pengaturan_pembayaran for select
  to anon, authenticated
  using (true);

drop policy if exists "Hanya admin ubah QRIS" on public.pengaturan_pembayaran;
create policy "Hanya admin ubah QRIS"
  on public.pengaturan_pembayaran for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.pengaturan_pembayaran to anon, authenticated;
grant insert, update, delete on public.pengaturan_pembayaran to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'pengaturan_pembayaran' and c.relreplident <> 'd'
  ) then
    alter table public.pengaturan_pembayaran replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pengaturan_pembayaran'
  ) then
    alter publication supabase_realtime add table public.pengaturan_pembayaran;
  end if;
end $$;

commit;

-- =========================================================
-- 5. TABEL BARANG DISUKAI USER (OPSIONAL / CADANGAN)
-- =========================================================
begin;

create table if not exists public.favorit (
  id bigint generated by default as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  alat_id bigint references public.alat (id) on delete cascade,
  api_tool_id bigint,
  api_tool_data jsonb,
  created_at timestamptz not null default now(),
  constraint favorit_target_check check (
    (alat_id is not null and api_tool_id is null)
    or (alat_id is null and api_tool_id is not null)
  ),
  unique (user_id, alat_id),
  unique (user_id, api_tool_id)
);

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'favorit' and not c.relrowsecurity
  ) then
    alter table public.favorit enable row level security;
  end if;
end $$;

drop policy if exists "User kelola favorit sendiri" on public.favorit;
create policy "User kelola favorit sendiri"
  on public.favorit for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.favorit to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'favorit' and c.relreplident <> 'd'
  ) then
    alter table public.favorit replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'favorit'
  ) then
    alter publication supabase_realtime add table public.favorit;
  end if;
end $$;

commit;

-- =========================================================
-- 6. TABEL NOTIFIKASI MASUK (OPSIONAL / CADANGAN)
-- =========================================================
begin;

create table if not exists public.notifikasi (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null default 'system' check (type in ('like', 'rent', 'system')),
  title text not null,
  body text not null,
  route text,
  params jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifikasi_user_created
  on public.notifikasi (user_id, created_at desc);

-- RPC aman untuk mengirim notifikasi ke admin atau user target dan mengambil expo_push_token
create or replace function public.create_notification_for_target(
  p_target_role text,
  p_target_user_id uuid,
  p_target_email text,
  p_type text,
  p_title text,
  p_body text,
  p_route text default null,
  p_params jsonb default null
)
returns table (recipient_user_id uuid, expo_push_token text)
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_id uuid := auth.uid();
  clean_type text := case when p_type in ('like', 'rent', 'system') then p_type else 'system' end;
begin
  if caller_id is null then
    return;
  end if;

  if p_target_role = 'admin' then
    return query
    with targets as (
      select p.id, p.expo_push_token
      from public.profiles p
      where (p.role = 'admin' or lower(p.email) = 'admin@sewaalat.com')
        and p.id <> caller_id
    ),
    inserted as (
      insert into public.notifikasi (user_id, type, title, body, route, params)
      select t.id, clean_type, p_title, p_body, p_route, p_params
      from targets t
    )
    select t.id, t.expo_push_token
    from targets t
    where nullif(trim(coalesce(t.expo_push_token, '')), '') is not null;
    return;
  end if;

  if public.is_admin() then
    return query
    with targets as (
      select p.id, p.expo_push_token
      from public.profiles p
      where p.id <> caller_id
        and (
          (
            p_target_role = 'all_users'
            and coalesce(p.role, 'user') <> 'admin'
            and lower(coalesce(p.email, '')) <> 'admin@sewaalat.com'
          )
          or (p_target_user_id is not null and p.id = p_target_user_id)
          or (
            p_target_user_id is null
            and nullif(trim(coalesce(p_target_email, '')), '') is not null
            and lower(p.email) = lower(trim(p_target_email))
          )
        )
    ),
    inserted as (
      insert into public.notifikasi (user_id, type, title, body, route, params)
      select t.id, clean_type, p_title, p_body, p_route, p_params
      from targets t
    )
    select t.id, t.expo_push_token
    from targets t
    where p_target_role = 'all_users'
      or nullif(trim(coalesce(t.expo_push_token, '')), '') is not null;
    return;
  end if;
end;
$$;

grant execute on function public.create_notification_for_target(text, uuid, text, text, text, text, text, jsonb) to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'notifikasi' and not c.relrowsecurity
  ) then
    alter table public.notifikasi enable row level security;
  end if;
end $$;

drop policy if exists "User kelola notifikasi sendiri" on public.notifikasi;
create policy "User kelola notifikasi sendiri"
  on public.notifikasi for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.notifikasi to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'notifikasi' and c.relreplident <> 'd'
  ) then
    alter table public.notifikasi replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifikasi'
  ) then
    alter publication supabase_realtime add table public.notifikasi;
  end if;
end $$;

commit;

-- =========================================================
-- 7. TABEL ULASAN ALAT
-- =========================================================
begin;

create table if not exists public.ulasan (
  id text primary key,
  target_key text not null,
  alat_id bigint,
  alat_nama text not null,
  user_id uuid references auth.users (id) on delete set null,
  author_name text not null,
  author_email text not null,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text not null,
  admin_reply text,
  admin_reply_at timestamptz,
  created_at timestamptz not null default now()
);

-- Bersihkan duplikat ulasan lama hanya jika ditemukan duplikat
do $$
begin
  if exists (
    select 1
    from public.ulasan
    group by target_key, coalesce(user_id::text, lower(author_email))
    having count(*) > 1
  ) then
    delete from public.ulasan u
    using (
      select id,
        row_number() over (
          partition by target_key, coalesce(user_id::text, lower(author_email))
          order by (admin_reply is not null) desc, created_at desc, id desc
        ) as rn
      from public.ulasan
    ) dup
    where u.id = dup.id and dup.rn > 1;
  end if;
end $$;

create unique index if not exists ulasan_unique_user_per_tool
  on public.ulasan (target_key, user_id)
  where user_id is not null;

create unique index if not exists ulasan_unique_email_per_tool
  on public.ulasan (target_key, lower(author_email));

create index if not exists idx_ulasan_target_created
  on public.ulasan (target_key, created_at desc);

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'ulasan' and not c.relrowsecurity
  ) then
    alter table public.ulasan enable row level security;
  end if;
end $$;

drop policy if exists "Semua user dapat membaca ulasan" on public.ulasan;
create policy "Semua user dapat membaca ulasan"
  on public.ulasan for select
  to anon, authenticated
  using (true);

drop policy if exists "Hanya user yang dapat membuat ulasan" on public.ulasan;
drop policy if exists "User dapat membuat ulasan" on public.ulasan;
create policy "Hanya user yang dapat membuat ulasan"
  on public.ulasan for insert
  to authenticated
  with check (
    not public.is_admin()
    and auth.uid() is not null
    and auth.uid() = user_id
    and lower(author_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and exists (
      select 1
      from public.pesanan_sewa p
      where (
        p.user_id = auth.uid()
        or lower(p.penyewa_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
      and p.status in ('Disewa', 'Selesai')
      and (
        (ulasan.target_key like 'alat-%' and p.alat_id = ulasan.alat_id)
        or (ulasan.target_key like 'api-%' and p.alat_id is null and lower(p.alat_nama) = lower(ulasan.alat_nama))
      )
    )
  );

drop policy if exists "Hanya admin yang dapat membalas ulasan" on public.ulasan;
create policy "Hanya admin yang dapat membalas ulasan"
  on public.ulasan for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.ulasan to anon, authenticated;
grant insert, update on public.ulasan to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'ulasan' and c.relreplident <> 'd'
  ) then
    alter table public.ulasan replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ulasan'
  ) then
    alter publication supabase_realtime add table public.ulasan;
  end if;
end $$;

commit;

-- =========================================================
-- 8. TABEL PERTANYAAN ALAT
-- =========================================================
begin;

create table if not exists public.pertanyaan (
  id text primary key,
  target_key text not null,
  alat_id bigint,
  alat_nama text not null,
  user_id uuid references auth.users (id) on delete set null,
  author_name text not null,
  author_email text not null,
  question text not null,
  admin_answer text,
  admin_answer_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_pertanyaan_target_created
  on public.pertanyaan (target_key, created_at desc);

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'pertanyaan' and not c.relrowsecurity
  ) then
    alter table public.pertanyaan enable row level security;
  end if;
end $$;

drop policy if exists "Semua user dapat membaca pertanyaan" on public.pertanyaan;
create policy "Semua user dapat membaca pertanyaan"
  on public.pertanyaan for select
  to anon, authenticated
  using (true);

drop policy if exists "Hanya user yang dapat mengajukan pertanyaan" on public.pertanyaan;
drop policy if exists "User dapat membuat pertanyaan" on public.pertanyaan;
create policy "Hanya user yang dapat mengajukan pertanyaan"
  on public.pertanyaan for insert
  to authenticated
  with check (
    (
      not public.is_admin()
      and auth.uid() is not null
      and auth.uid() = user_id
      and lower(author_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
    or (
      -- Aplikasi memakai .upsert() saat admin menjawab pertanyaan (termasuk pertanyaan bawaan)
      public.is_admin()
      and admin_answer is not null
    )
  );

drop policy if exists "Hanya admin yang dapat menjawab pertanyaan" on public.pertanyaan;
create policy "Hanya admin yang dapat menjawab pertanyaan"
  on public.pertanyaan for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.pertanyaan to anon, authenticated;
grant insert, update on public.pertanyaan to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'pertanyaan' and c.relreplident <> 'd'
  ) then
    alter table public.pertanyaan replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pertanyaan'
  ) then
    alter publication supabase_realtime add table public.pertanyaan;
  end if;
end $$;

commit;

-- =========================================================
-- 9. TABEL CHAT ADMIN & USER PER ALAT
-- =========================================================
begin;

create table if not exists public.chat_pesan (
  id text primary key,
  target_key text not null,
  alat_id bigint,
  alat_nama text not null,
  thread_user_id uuid references auth.users (id) on delete set null,
  thread_user_name text not null,
  thread_user_email text not null,
  sender_role text not null check (sender_role in ('user', 'admin')),
  sender_name text not null,
  message text not null default '',
  attachment_type text check (attachment_type in ('image', 'file', 'location')),
  attachment_url text,
  attachment_name text,
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chat_pesan' and column_name = 'attachment_type'
  ) then
    alter table public.chat_pesan add column attachment_type text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chat_pesan' and column_name = 'attachment_url'
  ) then
    alter table public.chat_pesan add column attachment_url text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chat_pesan' and column_name = 'attachment_name'
  ) then
    alter table public.chat_pesan add column attachment_name text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chat_pesan' and column_name = 'latitude'
  ) then
    alter table public.chat_pesan add column latitude double precision;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'chat_pesan' and column_name = 'longitude'
  ) then
    alter table public.chat_pesan add column longitude double precision;
  end if;

  if not exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'chat_pesan'
      and c.conname = 'chat_pesan_attachment_type_check'
  ) then
    alter table public.chat_pesan
      add constraint chat_pesan_attachment_type_check
      check (attachment_type is null or attachment_type in ('image', 'file', 'location'));
  end if;
end $$;

create index if not exists idx_chat_pesan_target_created
  on public.chat_pesan (target_key, created_at);

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'chat_pesan' and not c.relrowsecurity
  ) then
    alter table public.chat_pesan enable row level security;
  end if;
end $$;

drop policy if exists "User dan admin membaca chat terkait" on public.chat_pesan;
create policy "User dan admin membaca chat terkait"
  on public.chat_pesan for select
  to authenticated
  using (
    public.is_admin()
    or auth.uid() = thread_user_id
    or lower(thread_user_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "User dan admin mengirim pesan chat" on public.chat_pesan;
drop policy if exists "Authenticated users send chat messages" on public.chat_pesan;
create policy "User dan admin mengirim pesan chat"
  on public.chat_pesan for insert
  to authenticated
  with check (
    (
      not public.is_admin()
      and sender_role = 'user'
      and auth.uid() is not null
      and auth.uid() = thread_user_id
      and lower(thread_user_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
    or (
      public.is_admin()
      and sender_role = 'admin'
      and lower(thread_user_email) <> lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  );

grant select, insert on public.chat_pesan to authenticated;

do $$
begin
  if exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'chat_pesan' and c.relreplident <> 'd'
  ) then
    alter table public.chat_pesan replica identity default;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_pesan'
  ) then
    alter publication supabase_realtime add table public.chat_pesan;
  end if;
end $$;

commit;

-- =========================================================
-- 10. HAK AKSES SEQUENCE & SINKRONISASI PROFIL / ADMIN
-- =========================================================
begin;

grant usage, select on all sequences in schema public to authenticated;

update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb,
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object(
      'role', 'admin',
      'name', coalesce(nullif(raw_user_meta_data ->> 'name', ''), 'Administrator'),
      'status', coalesce(nullif(raw_user_meta_data ->> 'status', ''), 'Admin'),
      'campus', coalesce(nullif(raw_user_meta_data ->> 'campus', ''), '')
    )
where lower(email) = 'admin@sewaalat.com'
  and (
    coalesce(raw_app_meta_data ->> 'role', '') <> 'admin'
    or coalesce(raw_user_meta_data ->> 'role', '') <> 'admin'
    or nullif(raw_user_meta_data ->> 'name', '') is null
    or nullif(raw_user_meta_data ->> 'status', '') is null
  );

insert into public.profiles (id, email, name, status, campus, kabupaten, kecamatan, kelurahan, alamat_detail, avatar_url, role)
select
  u.id,
  coalesce(u.email, ''),
  coalesce(
    nullif(u.raw_user_meta_data ->> 'name', ''),
    case when lower(coalesce(u.email, '')) = 'admin@sewaalat.com' then 'Administrator' else '' end
  ),
  coalesce(
    nullif(u.raw_user_meta_data ->> 'status', ''),
    case when lower(coalesce(u.email, '')) = 'admin@sewaalat.com' then 'Admin' else 'Mahasiswa' end
  ),
  coalesce(u.raw_user_meta_data ->> 'campus', ''),
  coalesce(u.raw_user_meta_data ->> 'kabupaten', ''),
  coalesce(u.raw_user_meta_data ->> 'kecamatan', ''),
  coalesce(u.raw_user_meta_data ->> 'kelurahan', ''),
  coalesce(u.raw_user_meta_data ->> 'alamat_detail', ''),
  u.raw_user_meta_data ->> 'avatar_url',
  case
    when lower(coalesce(u.email, '')) = 'admin@sewaalat.com'
      or coalesce(u.raw_app_meta_data ->> 'role', '') = 'admin'
    then 'admin'
    else 'user'
  end
from auth.users u
where not exists (
  select 1
  from public.profiles p
  where lower(p.email) = lower(coalesce(u.email, ''))
    and p.id <> u.id
)
on conflict (id) do update
set email = excluded.email,
    role = case
      when lower(excluded.email) = 'admin@sewaalat.com' then 'admin'
      else public.profiles.role
    end,
    name = coalesce(nullif(public.profiles.name, ''), excluded.name),
    status = coalesce(nullif(public.profiles.status, ''), excluded.status),
    campus = coalesce(nullif(public.profiles.campus, ''), excluded.campus),
    kabupaten = coalesce(nullif(public.profiles.kabupaten, ''), excluded.kabupaten),
    kecamatan = coalesce(nullif(public.profiles.kecamatan, ''), excluded.kecamatan),
    kelurahan = coalesce(nullif(public.profiles.kelurahan, ''), excluded.kelurahan),
    alamat_detail = coalesce(nullif(public.profiles.alamat_detail, ''), excluded.alamat_detail),
    avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url)
where public.profiles.email is distinct from excluded.email
   or (lower(excluded.email) = 'admin@sewaalat.com' and public.profiles.role is distinct from 'admin')
   or (nullif(public.profiles.name, '') is null and nullif(excluded.name, '') is not null)
   or (nullif(public.profiles.status, '') is null and nullif(excluded.status, '') is not null)
   or (nullif(public.profiles.campus, '') is null and nullif(excluded.campus, '') is not null)
   or (nullif(public.profiles.kabupaten, '') is null and nullif(excluded.kabupaten, '') is not null)
   or (nullif(public.profiles.kecamatan, '') is null and nullif(excluded.kecamatan, '') is not null)
   or (nullif(public.profiles.kelurahan, '') is null and nullif(excluded.kelurahan, '') is not null)
   or (nullif(public.profiles.alamat_detail, '') is null and nullif(excluded.alamat_detail, '') is not null)
   or (public.profiles.avatar_url is null and excluded.avatar_url is not null);

commit;

-- =========================================================
-- 11. BUCKET SUPABASE STORAGE UNTUK GAMBAR & LAMPIRAN RINGAN
-- =========================================================
begin;

do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit)
  values ('media', 'media', true, 5242880)
  on conflict (id) do update
  set public = true,
      file_size_limit = 5242880;
exception
  when insufficient_privilege then
    raise notice 'Lewati pembuatan bucket storage.buckets (buat bucket public "media" secara manual jika diperlukan).';
end $$;

do $$
begin
  drop policy if exists "Media publik dapat dibaca" on storage.objects;
  create policy "Media publik dapat dibaca"
    on storage.objects for select
    to anon, authenticated
    using (bucket_id = 'media');

  drop policy if exists "Authenticated upload media" on storage.objects;
  create policy "Authenticated upload media"
    on storage.objects for insert
    to authenticated
    with check (bucket_id = 'media');

  drop policy if exists "Authenticated update delete media" on storage.objects;
  create policy "Authenticated update delete media"
    on storage.objects for update
    to authenticated
    using (bucket_id = 'media')
    with check (bucket_id = 'media');

  drop policy if exists "Authenticated delete media" on storage.objects;
  create policy "Authenticated delete media"
    on storage.objects for delete
    to authenticated
    using (bucket_id = 'media');
exception
  when insufficient_privilege then
    raise notice 'Lewati policy storage.objects (atur policy bucket "media" di menu Storage jika diperlukan).';
end $$;

commit;
