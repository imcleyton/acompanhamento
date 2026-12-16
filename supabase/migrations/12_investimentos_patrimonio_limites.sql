-- Investimentos e Patrimônio: limites de tamanho e de valor (a última barreira; as regras de cada campo ficam em
-- lib/invest-input.ts). Valores em centavos: 100000000000 = 1 bilhão de reais.
-- As tabelas já existiam (migração 01) e estavam vazias quando esta rodou.

alter table public.ativos
  add constraint ativos_price_max check (price <= 1000000000000),
  add constraint ativos_price_date_range check (price_date between date '2000-01-01' and date '2100-12-31'),
  add constraint ativos_sell_by_range check (sell_by is null or sell_by between date '2000-01-01' and date '2100-12-31'),
  -- O histórico é uma lista de { date, cents }; o teto de tamanho cobre vários anos de fechamentos diários.
  add constraint ativos_history_forma check (jsonb_typeof(history) = 'array' and pg_column_size(history) <= 300000);

alter table public.movimentos
  add constraint movimentos_date_range check (date between date '2000-01-01' and date '2100-12-31'),
  add constraint movimentos_qty_max check (qty <= 1000000000000),
  add constraint movimentos_unit_max check (unit <= 1000000000000),
  add constraint movimentos_fees_max check (fees <= 100000000000),
  add constraint movimentos_amount_max check (amount is null or amount <= 10000000000000),
  -- Compra e venda têm quantidade. Provento não tem quantidade nem preço, só o valor recebido (e o tipo dele).
  add constraint movimentos_forma check (
    (type in ('compra', 'venda') and qty > 0 and kind is null)
    or (type = 'provento' and qty = 0 and unit = 0 and fees = 0 and amount is not null and amount > 0)
  );

alter table public.bens
  add constraint bens_cost_max check (cost <= 10000000000000),
  add constraint bens_acquired_range check (acquired between date '2000-01-01' and date '2100-12-31');
