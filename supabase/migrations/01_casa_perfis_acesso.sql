-- Casa, perfis, convites e níveis de acesso por tela.
-- Funções auxiliares ficam no schema "private", que a API não expõe.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.houses (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Casa',
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  house_id uuid references public.houses (id) on delete set null,
  role text not null default 'member' check (role in ('keeper', 'member')),
  name text not null default '' check (char_length(name) <= 40),
  nickname text not null default '' check (char_length(nickname) <= 20),
  color text not null default 'azul' check (color in ('rosa', 'verde', 'azul', 'amarelo', 'roxo')),
  accent text not null default 'padrao' check (accent in ('padrao', 'rosa', 'verde', 'azul', 'amarelo', 'roxo')),
  phrase text not null default '' check (char_length(phrase) <= 80),
  photo text check (photo is null or (char_length(photo) <= 150000 and photo ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$')),
  created_at timestamptz not null default now()
);
create index profiles_house_id_idx on public.profiles (house_id);

create table public.invites (
  email text primary key check (email = lower(email)),
  house_id uuid not null references public.houses (id) on delete cascade,
  role text not null default 'member' check (role in ('keeper', 'member')),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index invites_house_id_idx on public.invites (house_id);

create table public.access_levels (
  member_id uuid not null references public.profiles (id) on delete cascade,
  screen text not null check (screen in ('iniciativas', 'agenda', 'financas', 'investimentos', 'patrimonio', 'trading')),
  level text not null check (level in ('nenhum', 'ver', 'editar')),
  primary key (member_id, screen)
);

-- ---------- Funções auxiliares ----------

create function private.my_house() returns uuid
language sql stable security definer set search_path = ''
as $$ select house_id from public.profiles where id = (select auth.uid()) $$;

create function private.is_keeper() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select role = 'keeper' and house_id is not null from public.profiles where id = (select auth.uid())), false) $$;

-- Nível da pessoa logada em uma tela. Quem cuida da casa edita tudo; sem linha na matriz, a resposta é "nenhum".
create function private.screen_level(p_screen text) returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when p.house_id is null then 'nenhum'
    when p.role = 'keeper' then 'editar'
    else coalesce((select a.level from public.access_levels a where a.member_id = p.id and a.screen = p_screen), 'nenhum')
  end
  from public.profiles p
  where p.id = (select auth.uid())
$$;

create function private.can_view(p_screen text) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.screen_level(p_screen) in ('ver', 'editar'), false) $$;

create function private.can_edit(p_screen text) returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.screen_level(p_screen) = 'editar', false) $$;

-- Verdadeiro para "Casa" (sem dono) ou para uma pessoa da mesma casa.
create function private.member_in_my_house(p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_id is null
    or exists (select 1 from public.profiles where id = p_id and house_id is not null and house_id = private.my_house())
$$;

create function private.is_house_keeper(p_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = p_id and role = 'keeper' and house_id is not null and house_id = private.my_house()) $$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ---------- Novo usuário ----------
-- Só entra numa casa quem tem convite. O primeiro usuário do projeto, quando ainda não existe casa, cria a casa e vira quem a cuida.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_invite public.invites%rowtype;
  v_house uuid;
  v_role text := 'member';
  v_name text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(v_email, '@', 1)), 40);
begin
  select * into v_invite from public.invites where email = v_email and used_at is null;
  if found then
    v_house := v_invite.house_id;
    v_role := v_invite.role;
    update public.invites set used_at = now() where email = v_email;
  elsif not exists (select 1 from public.houses) then
    insert into public.houses default values returning id into v_house;
    v_role := 'keeper';
  end if;

  insert into public.profiles (id, house_id, role, name) values (new.id, v_house, v_role, v_name);

  if v_house is not null and v_role = 'member' then
    insert into public.access_levels (member_id, screen, level) values
      (new.id, 'iniciativas', 'editar'),
      (new.id, 'agenda', 'editar'),
      (new.id, 'financas', 'editar'),
      (new.id, 'investimentos', 'editar'),
      (new.id, 'patrimonio', 'editar'),
      (new.id, 'trading', 'nenhum');
  end if;
  return new;
end
$$;
revoke execute on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------- Regras de acesso (RLS) ----------
alter table public.houses enable row level security;
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.access_levels enable row level security;

create policy "casa: ver a minha" on public.houses for select to authenticated
  using (id = (select private.my_house()));

create policy "perfis: ver os da casa" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (house_id is not null and house_id = (select private.my_house())));
create policy "perfis: alterar o meu" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "convites: quem cuida da casa vê" on public.invites for select to authenticated
  using (house_id = (select private.my_house()) and (select private.is_keeper()));
create policy "convites: quem cuida da casa cria" on public.invites for insert to authenticated
  with check (house_id = (select private.my_house()) and (select private.is_keeper()));
create policy "convites: quem cuida da casa apaga" on public.invites for delete to authenticated
  using (house_id = (select private.my_house()) and (select private.is_keeper()) and used_at is null);

create policy "acesso: ver o meu e, quem cuida, o da casa" on public.access_levels for select to authenticated
  using (member_id = (select auth.uid()) or ((select private.is_keeper()) and (select private.member_in_my_house(member_id))));
create policy "acesso: quem cuida altera" on public.access_levels for update to authenticated
  using ((select private.is_keeper()) and (select private.member_in_my_house(member_id)))
  with check ((select private.is_keeper()) and (select private.member_in_my_house(member_id)));

-- Permissões de tabela: ninguém sem login; cada papel só o que precisa. Perfil: a pessoa muda só os campos de apresentação.
revoke all on public.houses, public.profiles, public.invites, public.access_levels from anon, authenticated;
grant select on public.houses to authenticated;
grant select on public.profiles to authenticated;
grant update (name, nickname, color, accent, phrase, photo) on public.profiles to authenticated;
grant select, insert, delete on public.invites to authenticated;
grant select, update (level) on public.access_levels to authenticated;
