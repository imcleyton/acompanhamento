-- 13: a foto do perfil passa do banco (profiles.photo, um texto grande) para o Storage do Supabase.
--
-- Um arquivo por pessoa, num bucket privado: avatars/<casa>/<pessoa>/<id-gerado>.jpg. O nome nunca vem do arquivo enviado.
-- Quem lê: a casa toda (a foto aparece nas telas das duas pessoas). Quem escreve e apaga: só a própria pessoa, na própria pasta.
-- O app confere o conteúdo de novo no servidor e regrava o JPEG (sem EXIF, 256 px) antes de enviar; o bucket ainda recusa
-- qualquer coisa que não seja JPEG ou passe de 200 KB.
--
-- A coluna antiga profiles.photo continua existindo só para as fotos que já estavam no banco: o app as leva para o Storage
-- sozinho, na primeira vez em que a própria pessoa abre o sistema, e depois limpa a coluna.

alter table public.profiles add column if not exists photo_path text;

alter table public.profiles drop constraint if exists profiles_photo_path_check;
alter table public.profiles add constraint profiles_photo_path_check check (
  photo_path is null
  or (
    house_id is not null
    and photo_path ~ ('^' || house_id::text || '/' || id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg$')
  )
);

-- A API só vê as colunas liberadas (a tabela usa permissão por coluna).
grant select (photo_path) on public.profiles to authenticated;
grant update (photo_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 204800, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 204800, allowed_mime_types = array['image/jpeg'];

drop policy if exists "fotos: ler as da casa" on storage.objects;
drop policy if exists "fotos: enviar a minha" on storage.objects;
drop policy if exists "fotos: trocar a minha" on storage.objects;
drop policy if exists "fotos: apagar a minha" on storage.objects;

create policy "fotos: ler as da casa" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select private.my_house())::text);

create policy "fotos: enviar a minha" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select private.my_house())::text
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy "fotos: trocar a minha" on storage.objects for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select private.my_house())::text
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select private.my_house())::text
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

create policy "fotos: apagar a minha" on storage.objects for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select private.my_house())::text
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
