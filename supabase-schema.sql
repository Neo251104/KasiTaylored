-- ============================================================
-- KasiTaylored Studio — Production Schema
-- Run this ENTIRE block in Supabase SQL Editor
-- ============================================================
create extension if not exists "uuid-ossp";

drop table if exists payouts,discount_codes,brand_profiles,seller_profiles,wishlist,notifications,messages,reviews,order_items,cart_items,orders,products,profiles cascade;
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists handle_new_user(),decrement_stock(uuid),increment_code_usage(text);

create table profiles (id uuid primary key references auth.users(id) on delete cascade, name text, email text, role text not null default 'buyer', avatar_url text, created_at timestamptz not null default now());
create table seller_profiles (id uuid primary key default uuid_generate_v4(), seller_id uuid unique references profiles(id) on delete cascade, bank_name text, account_name text, account_number text, account_type text, branch_code text, updated_at timestamptz not null default now());
create table products (id uuid primary key default uuid_generate_v4(), seller_id uuid references profiles(id) on delete cascade, seller_name text, name text not null, price numeric not null, category text, quantity integer not null default 0, description text, sizes text[], image_url text, images text[], created_at timestamptz not null default now());
create table orders (id uuid primary key default uuid_generate_v4(), ref text unique not null, buyer_id uuid references profiles(id) on delete set null, buyer_name text, buyer_email text, buyer_phone text, address text, total numeric not null default 0, discount text, status text not null default 'Order Placed', created_at timestamptz not null default now());
create table order_items (id uuid primary key default uuid_generate_v4(), order_id uuid references orders(id) on delete cascade, product_id uuid, name text, price numeric, qty integer not null default 1, size text, seller text, image text, created_at timestamptz not null default now());
create table cart_items (id uuid primary key default uuid_generate_v4(), user_id uuid references profiles(id) on delete cascade, product_id uuid references products(id) on delete cascade, size text not null default '', qty integer not null default 1, created_at timestamptz not null default now(), unique(user_id,product_id,size));
create table reviews (id uuid primary key default uuid_generate_v4(), product_id uuid references products(id) on delete cascade, reviewer_id uuid references profiles(id) on delete set null, reviewer_name text, reviewer_email text, rating integer not null check(rating between 1 and 5), text text, verified boolean not null default false, created_at timestamptz not null default now());
create table messages (id uuid primary key default uuid_generate_v4(), buyer_email text not null, seller_name text not null, sender_role text not null, text text not null, read boolean not null default false, created_at timestamptz not null default now());
create table notifications (id uuid primary key default uuid_generate_v4(), user_id uuid references profiles(id) on delete cascade, type text, title text, body text, read boolean not null default false, created_at timestamptz not null default now());
create table wishlist (id uuid primary key default uuid_generate_v4(), user_id uuid references profiles(id) on delete cascade, product_id uuid references products(id) on delete cascade, created_at timestamptz not null default now(), unique(user_id,product_id));
create table brand_profiles (id uuid primary key default uuid_generate_v4(), seller_id uuid unique references profiles(id) on delete cascade, seller_name text unique not null, brand_name text, slug text unique, tagline text, bio text, location text, whatsapp text, instagram text, facebook text, logo text, updated_at timestamptz not null default now());
create table discount_codes (id uuid primary key default uuid_generate_v4(), code text unique not null, type text not null, value numeric not null default 0, min_order numeric not null default 0, expiry_date date, usage_limit integer not null default 0, usage_count integer not null default 0, active boolean not null default true, created_by text, created_at timestamptz not null default now());
create table payouts (id uuid primary key default uuid_generate_v4(), seller_name text not null, amount numeric, up_to_date timestamptz, paid_at timestamptz not null default now());

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', ''),
    coalesce(new.raw_user_meta_data->>'role', 'buyer')
  )
  on conflict (id) do nothing;
  return new;
exception
  when others then
    return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure handle_new_user();

create or replace function decrement_stock(product_id uuid) returns void as $$ begin update products set quantity=greatest(quantity-1,0) where id=product_id; end; $$ language plpgsql security definer;
create or replace function increment_code_usage(code_str text) returns void as $$ begin update discount_codes set usage_count=usage_count+1 where lower(code)=lower(code_str); end; $$ language plpgsql security definer;

alter table profiles enable row level security;
alter table seller_profiles enable row level security;
alter table products enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table cart_items enable row level security;
alter table reviews enable row level security;
alter table messages enable row level security;
alter table notifications enable row level security;
alter table wishlist enable row level security;
alter table brand_profiles enable row level security;
alter table discount_codes enable row level security;
alter table payouts enable row level security;

create policy "p_r" on profiles for select using(true);
create policy "p_u" on profiles for update using(auth.uid()=id);
create policy "sp_r" on seller_profiles for select using(true);
create policy "sp_m" on seller_profiles for all using(auth.uid()=seller_id);
create policy "pr_r" on products for select using(true);
create policy "pr_i" on products for insert with check(auth.uid()=seller_id);
create policy "pr_u" on products for update using(auth.uid()=seller_id);
create policy "pr_d" on products for delete using(auth.uid()=seller_id);
create policy "o_r"  on orders for select using(auth.uid()=buyer_id or exists(select 1 from profiles where id=auth.uid() and role in('seller','owner')));
create policy "o_i"  on orders for insert with check(auth.uid()=buyer_id);
create policy "o_u"  on orders for update using(true);
create policy "oi_r" on order_items for select using(true);
create policy "oi_i" on order_items for insert with check(auth.uid() is not null);
create policy "c_a"  on cart_items for all using(auth.uid()=user_id);
create policy "rv_r" on reviews for select using(true);
create policy "rv_i" on reviews for insert with check(auth.uid()=reviewer_id);
create policy "rv_d" on reviews for delete using(auth.uid()=reviewer_id or exists(select 1 from profiles where id=auth.uid() and role in('seller','owner')));
create policy "m_r"  on messages for select using(true);
create policy "m_i"  on messages for insert with check(auth.uid() is not null);
create policy "n_a"  on notifications for all using(auth.uid()=user_id);
create policy "w_a"  on wishlist for all using(auth.uid()=user_id);
create policy "b_r"  on brand_profiles for select using(true);
create policy "b_m"  on brand_profiles for all using(auth.uid()=seller_id);
create policy "dc_r" on discount_codes for select using(true);
create policy "dc_m" on discount_codes for all using(auth.uid() is not null);
create policy "py_r" on payouts for select using(true);
create policy "py_i" on payouts for insert with check(auth.uid() is not null);

-- STORAGE BUCKETS (run these separately in SQL editor):
-- insert into storage.buckets(id,name,public) values('product-images','product-images',true) on conflict do nothing;
-- insert into storage.buckets(id,name,public) values('avatars','avatars',true) on conflict do nothing;
-- create policy "pi_pub" on storage.objects for select using(bucket_id='product-images');
-- create policy "pi_up"  on storage.objects for insert with check(bucket_id='product-images' and auth.uid() is not null);
-- create policy "av_pub" on storage.objects for select using(bucket_id='avatars');
-- create policy "av_up"  on storage.objects for insert with check(bucket_id='avatars' and auth.uid() is not null);
-- create policy "av_del" on storage.objects for delete using(bucket_id='avatars' and auth.uid() is not null);
