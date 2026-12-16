-- Finanças (cartões, títulos, financiamentos, faturas pagas), Patrimônio (bens) e Investimentos (ativos, movimentos, radar).
-- Casa aberta: os dois veem e editam, conforme o nível de cada tela. Valores em centavos (bigint).

create table public.ativos (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid references public.profiles (id),
  ticker text not null check (char_length(ticker) between 1 and 40),
  name text not null default '' check (char_length(name) <= 120),
  cls text not null check (cls in ('acao', 'fii', 'etf', 'internacional', 'cripto', 'tesouro', 'renda-fixa', 'outro')),
  price bigint not null default 0 check (price >= 0),
  price_date date not null,
  history jsonb not null default '[]'::jsonb,
  purpose text not null check (purpose in ('reserva', 'curto', 'longo')),
  sell_by date,
  price_source text not null default 'manual' check (price_source in ('manual', 'importado', 'cotacao')),
  created_at timestamptz not null default now()
);
create index ativos_house_id_idx on public.ativos (house_id);
create index ativos_owner_id_idx on public.ativos (owner_id);
create unique index ativos_unico_idx on public.ativos (house_id, ticker, coalesce(owner_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table public.movimentos (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  ativo_id uuid not null references public.ativos (id) on delete cascade,
  date date not null,
  type text not null check (type in ('compra', 'venda', 'provento')),
  qty numeric not null default 0 check (qty >= 0),
  unit bigint not null default 0 check (unit >= 0),
  fees bigint not null default 0 check (fees >= 0),
  amount bigint check (amount is null or amount >= 0),
  kind text check (kind is null or kind in ('dividendo', 'jcp', 'rendimento', 'juros')),
  origin text not null default 'manual' check (origin in ('manual', 'importado')),
  created_at timestamptz not null default now()
);
create index movimentos_house_id_idx on public.movimentos (house_id);
create index movimentos_ativo_id_idx on public.movimentos (ativo_id);
create index movimentos_date_idx on public.movimentos (date);

create table public.watchlist (
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  ticker text not null check (char_length(ticker) between 1 and 40),
  primary key (house_id, ticker)
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid references public.profiles (id),
  name text not null check (char_length(name) between 1 and 60),
  closing_day int not null check (closing_day between 1 and 31),
  due_day int not null check (due_day between 1 and 31),
  created_at timestamptz not null default now()
);
create index cards_house_id_idx on public.cards (house_id);

create table public.titulos (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid references public.profiles (id),
  kind text not null check (kind in ('pagar', 'receber')),
  description text not null check (char_length(description) between 1 and 160),
  category text not null,
  mode text not null check (mode in ('avista', 'parcelado', 'mensal')),
  cents bigint not null check (cents >= 0),
  count int not null default 1 check (count >= 1),
  from_n int not null default 1 check (from_n >= 1),
  start_date date not null,
  until_date date,
  card_id uuid references public.cards (id),
  fatura_month text check (fatura_month is null or fatura_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  paid jsonb not null default '{}'::jsonb,
  asset text,
  ativo_id uuid references public.ativos (id) on delete set null,
  exceptions jsonb not null default '{}'::jsonb,
  steps jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index titulos_house_id_idx on public.titulos (house_id);
create index titulos_card_id_idx on public.titulos (card_id);
create index titulos_ativo_id_idx on public.titulos (ativo_id);
create index titulos_owner_id_idx on public.titulos (owner_id);

create table public.financiamentos (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid references public.profiles (id),
  description text not null check (char_length(description) between 1 and 160),
  asset text,
  principal bigint not null check (principal > 0),
  rate numeric not null check (rate >= 0 and rate < 1),
  count int not null check (count >= 1),
  first_date date not null,
  paid jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index financiamentos_house_id_idx on public.financiamentos (house_id);
create index financiamentos_owner_id_idx on public.financiamentos (owner_id);

create table public.faturas_pagas (
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  card_id uuid not null references public.cards (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  paid_on date not null,
  primary key (card_id, month)
);
create index faturas_pagas_house_id_idx on public.faturas_pagas (house_id);

create table public.bens (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid references public.profiles (id),
  name text not null check (char_length(name) between 1 and 120),
  type text not null check (type in ('imovel', 'veiculo', 'outro')),
  acquired date not null,
  cost bigint not null check (cost >= 0),
  rate numeric not null default 0 check (rate > -1 and rate < 1),
  created_at timestamptz not null default now()
);
create index bens_house_id_idx on public.bens (house_id);
create index bens_owner_id_idx on public.bens (owner_id);

-- ---------- RLS: casa aberta, por nível de acesso da tela ----------
-- Ler Finanças e Investimentos também vale para quem pode ver o Patrimônio, que soma os dois. Escrever, só com o nível da própria tela.
create function pg_temp.mkpol(t text, view_expr text, edit_expr text, extra text) returns void
language plpgsql as $f$
begin
  execute format('alter table public.%I enable row level security', t);
  execute format('create policy %I on public.%I for select to authenticated using (house_id = (select private.my_house()) and (%s))',
    t || ': ver', t, view_expr);
  execute format('create policy %I on public.%I for insert to authenticated with check (house_id = (select private.my_house()) and (%s) and (%s))',
    t || ': criar', t, edit_expr, extra);
  execute format('create policy %I on public.%I for update to authenticated using (house_id = (select private.my_house()) and (%s)) with check (house_id = (select private.my_house()) and (%s) and (%s))',
    t || ': alterar', t, edit_expr, edit_expr, extra);
  execute format('create policy %I on public.%I for delete to authenticated using (house_id = (select private.my_house()) and (%s))',
    t || ': apagar', t, edit_expr);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant select, insert, update, delete on public.%I to authenticated', t);
end
$f$;

select pg_temp.mkpol('cards',
  $v$(select private.can_view('financas')) or (select private.can_view('patrimonio'))$v$,
  $v$(select private.can_edit('financas'))$v$,
  $v$(select private.member_in_my_house(owner_id))$v$);

select pg_temp.mkpol('titulos',
  $v$(select private.can_view('financas')) or (select private.can_view('patrimonio'))$v$,
  $v$(select private.can_edit('financas'))$v$,
  $v$(select private.member_in_my_house(owner_id))
     and (card_id is null or exists (select 1 from public.cards c where c.id = card_id))
     and (ativo_id is null or exists (select 1 from public.ativos a where a.id = ativo_id))$v$);

select pg_temp.mkpol('financiamentos',
  $v$(select private.can_view('financas')) or (select private.can_view('patrimonio'))$v$,
  $v$(select private.can_edit('financas'))$v$,
  $v$(select private.member_in_my_house(owner_id))$v$);

select pg_temp.mkpol('faturas_pagas',
  $v$(select private.can_view('financas')) or (select private.can_view('patrimonio'))$v$,
  $v$(select private.can_edit('financas'))$v$,
  $v$exists (select 1 from public.cards c where c.id = card_id)$v$);

select pg_temp.mkpol('ativos',
  $v$(select private.can_view('investimentos')) or (select private.can_view('patrimonio'))$v$,
  $v$(select private.can_edit('investimentos'))$v$,
  $v$(select private.member_in_my_house(owner_id))$v$);

select pg_temp.mkpol('movimentos',
  $v$(select private.can_view('investimentos')) or (select private.can_view('patrimonio'))$v$,
  $v$(select private.can_edit('investimentos'))$v$,
  $v$exists (select 1 from public.ativos a where a.id = ativo_id)$v$);

select pg_temp.mkpol('watchlist',
  $v$(select private.can_view('investimentos'))$v$,
  $v$(select private.can_edit('investimentos'))$v$,
  $v$true$v$);

select pg_temp.mkpol('bens',
  $v$(select private.can_view('patrimonio'))$v$,
  $v$(select private.can_edit('patrimonio'))$v$,
  $v$(select private.member_in_my_house(owner_id))$v$);
