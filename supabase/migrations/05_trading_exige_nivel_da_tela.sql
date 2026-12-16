-- Trading: o nível da tela vale para todos, inclusive para as linhas da própria pessoa. Sem acesso à tela, nada de ler nem gravar.
create function pg_temp.retrading(t text) returns void
language plpgsql as $f$
declare
  v_view text := $v$(select private.can_view('trading')) and (owner_id = (select auth.uid()) or (select private.is_house_keeper(owner_id)))$v$;
  v_edit text := $v$(select private.can_edit('trading')) and (owner_id = (select auth.uid()) or (select private.is_house_keeper(owner_id)))$v$;
begin
  execute format('drop policy %I on public.%I', t || ': ver', t);
  execute format('drop policy %I on public.%I', t || ': criar', t);
  execute format('drop policy %I on public.%I', t || ': alterar', t);
  execute format('drop policy %I on public.%I', t || ': apagar', t);
  execute format('create policy %I on public.%I for select to authenticated using (house_id = (select private.my_house()) and (%s))',
    t || ': ver', t, v_view);
  execute format('create policy %I on public.%I for insert to authenticated with check (house_id = (select private.my_house()) and (%s))',
    t || ': criar', t, v_edit);
  execute format('create policy %I on public.%I for update to authenticated using (house_id = (select private.my_house()) and (%s)) with check (house_id = (select private.my_house()) and (%s))',
    t || ': alterar', t, v_edit, v_edit);
  execute format('create policy %I on public.%I for delete to authenticated using (house_id = (select private.my_house()) and (%s))',
    t || ': apagar', t, v_edit);
end
$f$;

select pg_temp.retrading('trading_lancs');
select pg_temp.retrading('trading_custos');
select pg_temp.retrading('trading_saques');
select pg_temp.retrading('trading_day_notes');
select pg_temp.retrading('trading_settings');
select pg_temp.retrading('trading_rates');
