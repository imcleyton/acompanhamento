-- Finanças: limites de tamanho e de valor (a última barreira; as regras de cada campo ficam em lib/finance-input.ts)
-- e a ligação do lançamento com o saque do Trading que o originou.
-- Valores em centavos: 100000000000 = 1 bilhão.

-- De qual saque do Trading veio a retirada (e o imposto dela). Serve para o saque não aparecer duas vezes na lista de lançar.
-- Se o saque for apagado no Trading, o lançamento fica, só perde a ligação. A tabela do Trading não é aberta à Camila:
-- ela só vê o código do saque no lançamento, nunca os dados dele.
alter table public.titulos
  add column saque_id uuid references public.trading_saques(id) on delete set null;
create index titulos_saque_id_idx on public.titulos (saque_id) where saque_id is not null;

alter table public.titulos
  add constraint titulos_category_len check (char_length(category) between 1 and 40),
  add constraint titulos_asset_len check (asset is null or char_length(asset) <= 80),
  add constraint titulos_cents_max check (cents <= 100000000000),
  add constraint titulos_count_max check (count <= 600 and from_n <= count),
  add constraint titulos_avista_um check (mode = 'parcelado' or (count = 1 and from_n = 1)),
  add constraint titulos_start_range check (start_date between date '2000-01-01' and date '2100-12-31'),
  add constraint titulos_until_range check (until_date is null or (until_date >= start_date and until_date <= date '2100-12-31')),
  add constraint titulos_cartao_so_pagar check (card_id is null or kind = 'pagar'),
  add constraint titulos_json_forma check (
    jsonb_typeof(paid) = 'object' and jsonb_typeof(exceptions) = 'object' and jsonb_typeof(steps) = 'object'
  ),
  add constraint titulos_json_tamanho check (
    pg_column_size(paid) <= 20000 and pg_column_size(exceptions) <= 200000 and pg_column_size(steps) <= 200000
  );

alter table public.financiamentos
  add constraint financiamentos_asset_len check (asset is null or char_length(asset) <= 80),
  add constraint financiamentos_principal_max check (principal <= 1000000000000),
  add constraint financiamentos_count_max check (count <= 600),
  add constraint financiamentos_first_range check (first_date between date '2000-01-01' and date '2100-12-31'),
  add constraint financiamentos_paid_forma check (jsonb_typeof(paid) = 'object' and pg_column_size(paid) <= 20000);

alter table public.faturas_pagas
  add constraint faturas_pagas_data_range check (paid_on between date '2000-01-01' and date '2100-12-31');
