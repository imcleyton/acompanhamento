-- 14: usuário de só leitura para o backup diário (GitHub Actions).
-- Sem senha aqui: a senha quem define é o Cleyton, no SQL Editor, e ela nunca passa por conversa.
-- Lê tudo (inclusive o que as regras de linha escondem), mas não consegue apagar, mudar nem criar nada.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'backup_reader') then
    create role backup_reader with login bypassrls connection limit 2;
  end if;
end $$;

grant pg_read_all_data to backup_reader;
alter role backup_reader set default_transaction_read_only = on;
