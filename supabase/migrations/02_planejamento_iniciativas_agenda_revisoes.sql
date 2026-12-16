-- Metas e valores de referência da casa, iniciativas (épicos e metas), agenda, revisões e fechamentos do mês.

create table public.house_settings (
  house_id uuid primary key references public.houses (id) on delete cascade,
  salary numeric not null default 9235 check (salary >= 0),
  target numeric not null default 30000 check (target >= 0),
  household_expense numeric not null default 10000 check (household_expense >= 0),
  reserve_target numeric not null default 30000 check (reserve_target >= 0),
  aporte_goal numeric not null default 3000 check (aporte_goal >= 0),
  usd_brl numeric not null default 5.5 check (usd_brl > 0),
  tax_ref numeric not null default 0.2 check (tax_ref >= 0 and tax_ref <= 1),
  trading_month_usd numeric not null default 3000 check (trading_month_usd >= 0),
  trading_day_usd numeric not null default 189 check (trading_day_usd >= 0),
  updated_at timestamptz not null default now()
);

create function private.new_house_defaults() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.house_settings (house_id) values (new.id) on conflict do nothing;
  return new;
end
$$;
revoke execute on function private.new_house_defaults() from public, anon, authenticated;
create trigger on_house_created after insert on public.houses
  for each row execute function private.new_house_defaults();
insert into public.house_settings (house_id) select id from public.houses on conflict do nothing;

create table public.month_closings (
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  salary bigint not null check (salary >= 0),
  trading bigint not null,
  closed_on date not null,
  house_snapshot jsonb,
  primary key (owner_id, month)
);

create table public.initiatives (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  pillar text not null check (pillar in ('Estudo', 'Trabalho', 'Gestão')),
  priority text not null default 'media' check (priority in ('alta', 'media', 'baixa')),
  start_date date not null,
  reward text not null default '' check (char_length(reward) <= 200),
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index initiatives_house_id_idx on public.initiatives (house_id);
create index initiatives_owner_id_idx on public.initiatives (owner_id);

create table public.epics (
  id uuid primary key default gen_random_uuid(),
  initiative_id uuid not null references public.initiatives (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  deadline date not null,
  effort numeric not null default 0 check (effort >= 0),
  reward text not null default '' check (char_length(reward) <= 200),
  position int not null default 0
);
create index epics_initiative_id_idx on public.epics (initiative_id);

create table public.epic_tasks (
  id uuid primary key default gen_random_uuid(),
  epic_id uuid not null references public.epics (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  unit text not null check (char_length(unit) between 1 and 40),
  target numeric not null check (target >= 0),
  current numeric not null default 0 check (current >= 0),
  month text check (month is null or month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  position int not null default 0
);
create index epic_tasks_epic_id_idx on public.epic_tasks (epic_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  house_id uuid not null default private.my_house() references public.houses (id) on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  pillar text not null check (pillar in ('Estudo', 'Trabalho', 'Gestão')),
  date date not null,
  hours numeric not null default 0 check (hours >= 0 and hours <= 24),
  shared boolean not null default false,
  done boolean not null default false,
  link_epic_task_id uuid references public.epic_tasks (id) on delete set null,
  amount numeric check (amount is null or amount >= 0),
  series uuid,
  created_at timestamptz not null default now()
);
create index tasks_house_id_idx on public.tasks (house_id);
create index tasks_owner_id_idx on public.tasks (owner_id);
create index tasks_date_idx on public.tasks (date);
create index tasks_link_idx on public.tasks (link_epic_task_id);
create index tasks_series_idx on public.tasks (series);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('Semanal', 'Mensal', 'Trimestral', 'Anual')),
  period text not null,
  summary text not null default '',
  date date not null,
  key text,
  answers jsonb,
  priorities text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index reviews_author_id_idx on public.reviews (author_id);

-- ---------- Funções de escrita em filhos ----------
create function private.can_edit_initiative(p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.initiatives i
    where i.id = p_id
      and i.house_id = private.my_house()
      and (i.owner_id = (select auth.uid()) or i.shared)
      and private.can_edit('iniciativas')
  )
$$;

create function private.can_edit_epic(p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select private.can_edit_initiative(e.initiative_id) from public.epics e where e.id = p_id), false) $$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke execute on function private.handle_new_user() from authenticated;
revoke execute on function private.new_house_defaults() from authenticated;

-- ---------- RLS ----------
alter table public.house_settings enable row level security;
alter table public.month_closings enable row level security;
alter table public.initiatives enable row level security;
alter table public.epics enable row level security;
alter table public.epic_tasks enable row level security;
alter table public.tasks enable row level security;
alter table public.reviews enable row level security;

create policy "metas da casa: ver" on public.house_settings for select to authenticated
  using (house_id = (select private.my_house()));
create policy "metas da casa: quem cuida altera" on public.house_settings for update to authenticated
  using (house_id = (select private.my_house()) and (select private.is_keeper()))
  with check (house_id = (select private.my_house()) and (select private.is_keeper()));

create policy "fechamentos: só do dono" on public.month_closings for all to authenticated
  using (owner_id = (select auth.uid()) and (select private.my_house()) is not null)
  with check (owner_id = (select auth.uid()) and (select private.my_house()) is not null);

-- Iniciativas: o dono vê as suas; a outra pessoa só as compartilhadas, e só com acesso à tela.
create policy "iniciativas: ver" on public.initiatives for select to authenticated
  using (house_id = (select private.my_house()) and (select private.can_view('iniciativas')) and (owner_id = (select auth.uid()) or shared));
create policy "iniciativas: criar" on public.initiatives for insert to authenticated
  with check (house_id = (select private.my_house()) and (select private.can_edit('iniciativas'))
    and (owner_id = (select auth.uid()) or shared) and (select private.member_in_my_house(owner_id)));
create policy "iniciativas: alterar" on public.initiatives for update to authenticated
  using (house_id = (select private.my_house()) and (select private.can_edit('iniciativas')) and (owner_id = (select auth.uid()) or shared))
  with check (house_id = (select private.my_house()) and (select private.can_edit('iniciativas'))
    and (owner_id = (select auth.uid()) or shared) and (select private.member_in_my_house(owner_id)));
create policy "iniciativas: apagar" on public.initiatives for delete to authenticated
  using (house_id = (select private.my_house()) and (select private.can_edit('iniciativas')) and (owner_id = (select auth.uid()) or shared));

-- Épicos e metas herdam a visibilidade da iniciativa.
create policy "epicos: ver" on public.epics for select to authenticated
  using (exists (select 1 from public.initiatives i where i.id = epics.initiative_id));
create policy "epicos: criar" on public.epics for insert to authenticated
  with check ((select private.can_edit_initiative(initiative_id)));
create policy "epicos: alterar" on public.epics for update to authenticated
  using ((select private.can_edit_initiative(initiative_id))) with check ((select private.can_edit_initiative(initiative_id)));
create policy "epicos: apagar" on public.epics for delete to authenticated
  using ((select private.can_edit_initiative(initiative_id)));

create policy "metas: ver" on public.epic_tasks for select to authenticated
  using (exists (select 1 from public.epics e where e.id = epic_tasks.epic_id));
create policy "metas: criar" on public.epic_tasks for insert to authenticated
  with check ((select private.can_edit_epic(epic_id)));
create policy "metas: alterar" on public.epic_tasks for update to authenticated
  using ((select private.can_edit_epic(epic_id))) with check ((select private.can_edit_epic(epic_id)));
create policy "metas: apagar" on public.epic_tasks for delete to authenticated
  using ((select private.can_edit_epic(epic_id)));

-- Agenda: mesma regra das iniciativas.
create policy "tarefas: ver" on public.tasks for select to authenticated
  using (house_id = (select private.my_house()) and (select private.can_view('agenda')) and (owner_id = (select auth.uid()) or shared));
create policy "tarefas: criar" on public.tasks for insert to authenticated
  with check (house_id = (select private.my_house()) and (select private.can_edit('agenda'))
    and (owner_id = (select auth.uid()) or shared) and (select private.member_in_my_house(owner_id)));
create policy "tarefas: alterar" on public.tasks for update to authenticated
  using (house_id = (select private.my_house()) and (select private.can_edit('agenda')) and (owner_id = (select auth.uid()) or shared))
  with check (house_id = (select private.my_house()) and (select private.can_edit('agenda'))
    and (owner_id = (select auth.uid()) or shared) and (select private.member_in_my_house(owner_id)));
create policy "tarefas: apagar" on public.tasks for delete to authenticated
  using (house_id = (select private.my_house()) and (select private.can_edit('agenda')) and (owner_id = (select auth.uid()) or shared));

create policy "revisoes: só do autor" on public.reviews for all to authenticated
  using (author_id = (select auth.uid()) and (select private.my_house()) is not null)
  with check (author_id = (select auth.uid()) and (select private.my_house()) is not null);

-- Permissões de tabela
revoke all on public.house_settings, public.month_closings, public.initiatives, public.epics, public.epic_tasks, public.tasks, public.reviews
  from anon, authenticated;
grant select, update on public.house_settings to authenticated;
grant select, insert, update, delete on public.month_closings, public.initiatives, public.epics, public.epic_tasks, public.tasks, public.reviews
  to authenticated;
