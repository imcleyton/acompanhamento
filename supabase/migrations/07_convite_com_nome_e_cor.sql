-- O convite passa a carregar o nome e a cor do avatar de quem vai entrar, para o perfil já nascer certo.
alter table public.invites add column name text check (name is null or char_length(name) between 1 and 40);
alter table public.invites add column color text check (color is null or color in ('rosa', 'verde', 'azul', 'amarelo', 'roxo'));

update public.invites set name = 'Cleyton', color = 'azul' where email = 'pro.cleyton@gmail.com';
update public.invites set name = 'Camila', color = 'rosa' where email = 'camilazelialves@gmail.com';

-- Perfil do Cleyton, já criado antes do nome entrar no convite.
update public.profiles set name = 'Cleyton', color = 'azul'
where role = 'keeper' and name = 'pro.cleyton';

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_invite public.invites%rowtype;
  v_house uuid;
  v_role text := 'member';
  v_color text := 'azul';
  v_name text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(v_email, '@', 1)), 40);
begin
  select * into v_invite from public.invites where email = v_email and used_at is null;
  if found then
    v_house := v_invite.house_id;
    v_role := v_invite.role;
    v_name := coalesce(v_invite.name, v_name);
    v_color := coalesce(v_invite.color, v_color);
    update public.invites set used_at = now() where email = v_email;
  elsif not exists (select 1 from public.houses) then
    insert into public.houses default values returning id into v_house;
    v_role := 'keeper';
  end if;

  insert into public.profiles (id, house_id, role, name, color) values (new.id, v_house, v_role, v_name, v_color);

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
