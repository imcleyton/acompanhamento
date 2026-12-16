-- Um saque do Trading vira uma retirada só em Finanças, mesmo que dois aparelhos o lancem ao mesmo tempo:
-- o segundo lançamento é recusado pelo banco. O imposto (despesa) ligado ao mesmo saque não conta aqui.
create unique index titulos_saque_retirada_unica on public.titulos (saque_id) where saque_id is not null and kind = 'receber';
