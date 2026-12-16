-- Uma revisão por pessoa, tipo e período: a tela já substitui a anterior; o banco passa a garantir (e permite gravar "ou atualizar").
create unique index if not exists reviews_author_kind_key_idx on public.reviews (author_id, kind, key);

-- Limites do que a tela aceita, repetidos aqui para que nada fora deles entre mesmo que alguém fale direto com o banco.
alter table public.reviews
  add constraint reviews_period_len check (char_length(period) between 1 and 80),
  add constraint reviews_summary_len check (char_length(summary) <= 600),
  add constraint reviews_priorities_max check (cardinality(priorities) <= 3),
  add constraint reviews_key_format check (key is null or key ~ '^\d{4}(-\d{2}(-\d{2})?|-Q[1-4])?$'),
  add constraint reviews_answers_size check (answers is null or octet_length(answers::text) <= 10000);

alter table public.month_closings
  add constraint month_closings_house_snapshot_size check (house_snapshot is null or octet_length(house_snapshot::text) <= 2000);
