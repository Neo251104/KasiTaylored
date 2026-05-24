-- ============================================================
-- KasiTaylored Studio — SQL Helper Functions
-- Run this in your Supabase SQL Editor AFTER the main schema
-- ============================================================

-- Decrement product stock atomically
create or replace function decrement_stock(product_id uuid)
returns void as $$
begin
  update products
  set quantity = greatest(quantity - 1, 0)
  where id = product_id;
end;
$$ language plpgsql security definer;

-- Increment discount code usage atomically
create or replace function increment_code_usage(code_str text)
returns void as $$
begin
  update discount_codes
  set usage_count = usage_count + 1
  where lower(code) = lower(code_str);
end;
$$ language plpgsql security definer;
