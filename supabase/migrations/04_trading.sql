-- Diário de trading: só do dono. Outra pessoa só entra se o dono da casa abrir a tela Trading para ela (padrão: fechado).

create table public.trading_lancs (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id),
  date date not null,
  time text check (time is null or time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  kind text not null check (kind in ('operacao', 'resumo')),
  ativo text not null default '',
  setup text not null default '',
  dir text check (dir is null or dir in ('compra', 'venda')),
  qty numeric not null default 0 check (qty >= 0),
  bruto bigint not null,
  mesa bigint not null default 0 check (mesa >= 0),
  taxas bigint not null default 0 check (taxas >= 0),
  risco bigint check (risco is null or risco >= 0),
  plano boolean,
  note text,
  mercado text not null default 'internacional' check (mercado in ('internacional', 'brasil')),
  created_at timestamptz not null default now()
);
create index trading_lancs_house_id_idx on public.trading_lancs (house_id);
create index trading_lancs_owner_date_idx on public.trading_lancs (owner_id, date);

create table public.trading_custos (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id),
  date date not null,
  label text not null check (char_length(label) between 1 and 120),
  cents bigint not null check (cents >= 0),
  mercado text not null default 'internacional' check (mercado in ('internacional', 'brasil')),
  created_at timestamptz not null default now()
);
create index trading_custos_house_id_idx on public.trading_custos (house_id);
create index trading_custos_owner_date_idx on public.trading_custos (owner_id, date);

create table public.trading_saques (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id),
  date date not null,
  valor bigint not null check (valor > 0),
  usd_brl numeric check (usd_brl is null or usd_brl > 0),
  mercado text not null default 'internacional' check (mercado in ('internacional', 'brasil')),
  created_at timestamptz not null default now()
);
create index trading_saques_house_id_idx on public.trading_saques (house_id);
create index trading_saques_owner_date_idx on public.trading_saques (owner_id, date);

create table public.trading_day_notes (
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id),
  date date not null,
  plano text not null default '',
  revisao text not null default '',
  acertos text not null default '',
  erros text not null default '',
  primary key (owner_id, date)
);
create index trading_day_notes_house_id_idx on public.trading_day_notes (house_id);

create table public.trading_settings (
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid primary key default auth.uid() references public.profiles (id),
  mesa_pct numeric not null default 10 check (mesa_pct >= 0 and mesa_pct <= 100),
  goal_month bigint not null default 300000 check (goal_month >= 0),
  goal_day bigint not null default 18900 check (goal_day >= 0)
);
create index trading_settings_house_id_idx on public.trading_settings (house_id);

-- Dólar do mês, para converter o que foi lançado em reais.
create table public.trading_rates (
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  rate numeric not null check (rate > 0),
  primary key (owner_id, month)
);
create index trading_rates_house_id_idx on public.trading_rates (house_id);

-- ---------- RLS ----------
create function pg_temp.mktrading(t text) returns void
language plpgsql as $f$
declare
  v_view text := $v$owner_id = (select auth.uid()) or ((select private.can_view('trading')) and (select private.is_house_keeper(owner_id)))$v$;
  v_edit text := $v$owner_id = (select auth.uid()) or ((select private.can_edit('trading')) and (select private.is_house_keeper(owner_id)))$v$;
begin
  execute format('alter table public.%I enable row level security', t);
  execute format('create policy %I on public.%I for select to authenticated using (house_id = (select private.my_house()) and (%s))',
    t || ': ver', t, v_view);
  execute format('create policy %I on public.%I for insert to authenticated with check (house_id = (select private.my_house()) and (%s))',
    t || ': criar', t, v_edit);
  execute format('create policy %I on public.%I for update to authenticated using (house_id = (select private.my_house()) and (%s)) with check (house_id = (select private.my_house()) and (%s))',
    t || ': alterar', t, v_edit, v_edit);
  execute format('create policy %I on public.%I for delete to authenticated using (house_id = (select private.my_house()) and (%s))',
    t || ': apagar', t, v_edit);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant select, insert, update, delete on public.%I to authenticated', t);
end
$f$;

select pg_temp.mktrading('trading_lancs');
select pg_temp.mktrading('trading_custos');
select pg_temp.mktrading('trading_saques');
select pg_temp.mktrading('trading_day_notes');
select pg_temp.mktrading('trading_settings');
select pg_temp.mktrading('trading_rates');
