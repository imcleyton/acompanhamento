-- Limites de tamanho e de valor nas tabelas do Trading, para o banco recusar o que a tela nunca manda
-- (as regras de cada campo continuam em lib/trading-input.ts; aqui é a última barreira).
-- Valores em centavos: 100000000000 = 1 bilhão na moeda do mercado.

alter table public.trading_lancs
  add constraint trading_lancs_ativo_len check (char_length(ativo) <= 60),
  add constraint trading_lancs_setup_len check (char_length(setup) <= 80),
  add constraint trading_lancs_note_len check (note is null or char_length(note) <= 600),
  add constraint trading_lancs_qty_max check (qty <= 10000000),
  add constraint trading_lancs_valores_max check (
    abs(bruto) <= 100000000000 and mesa <= 100000000000 and taxas <= 100000000000 and (risco is null or risco <= 100000000000)
  );

alter table public.trading_custos
  add constraint trading_custos_cents_max check (cents <= 100000000000);

alter table public.trading_saques
  add constraint trading_saques_valor_max check (valor <= 100000000000),
  add constraint trading_saques_usd_brl_max check (usd_brl is null or usd_brl <= 100);

alter table public.trading_rates
  add constraint trading_rates_rate_max check (rate <= 100);

alter table public.trading_day_notes
  add constraint trading_day_notes_len check (
    char_length(plano) <= 1200 and char_length(revisao) <= 1200 and char_length(acertos) <= 1200 and char_length(erros) <= 1200
  );

alter table public.trading_settings
  add constraint trading_settings_metas_max check (goal_month <= 100000000000 and goal_day <= 100000000000);
