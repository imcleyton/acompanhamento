# Backup diário do banco

Uma cópia **criptografada** do banco é feita todo dia às 03:17 (Brasília) pelo GitHub e guardada por **90 dias** na aba **Actions** do repositório. Quem faz é o arquivo `.github/workflows/backup.yml`, que é uma **cópia** de `docs/backup-workflow.yml` (as ferramentas do Claude não podem escrever dentro de `.github/`, então o modelo mora em `docs/` e o Cleyton copia; ver o comando no fim deste guia).

## O que entra e o que não entra

- **Entra:** todas as tabelas e dados do sistema (schemas `public` e `private`, com as regras de acesso) e as contas de login (schema `auth`: e-mails e senhas já embaralhadas pelo Supabase).
- **Não entra:** os arquivos do Storage (hoje só as **fotos de perfil**; é só subir de novo) e o que o Supabase mantém por conta própria. A estrutura do Storage vem das migrações salvas em `supabase/migrations/`.
- O Supabase gratuito **não** guarda cópias para restaurar. Este backup é a única cópia fora do projeto.

## Como é protegido

- O backup usa o usuário `backup_reader`, que **só lê** (a migração `14_backup_leitura.sql` cria o usuário sem senha; a senha quem define é o Cleyton, no SQL Editor). Se a senha vazasse, ninguém poderia apagar nem mudar nada.
- O arquivo sai **criptografado** (AES-256) com uma frase-senha que só o Cleyton conhece. **Sem essa frase o backup não abre, nem para o GitHub.** Guarde-a num gerenciador de senhas, fora do projeto.
- Os três segredos ficam em *Settings → Secrets and variables → Actions* do repositório (que deve estar **Privado**): `BACKUP_DB_HOST`, `BACKUP_DB_PASSWORD` e `BACKUP_PASSPHRASE`.
- A execução confere sozinha que veio uma linha de dados para cada tabela e que a cópia criptografada abre igual à original. Se algo falhar, a execução fica vermelha e o GitHub avisa por e-mail.

## Rodar na hora (teste)

1. No repositório, aba **Actions** → **Backup diário do banco** → **Run workflow** → **Run workflow**.
2. Espere uns 2 minutos. Verde = deu certo. A página da execução mostra um resumo (arquivo, tamanho, tabelas).

## Baixar uma cópia

1. **Actions** → clique na execução → role até **Artifacts** → clique em `backup-banco-AAAA-MM-DD`. Baixa um `.zip`; o arquivo `acompanhamento_AAAA-MM-DD.dump.enc` está dentro.

## Abrir uma cópia (Windows)

No **Git Bash** (vem com o Git), na pasta do arquivo:

```
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in acompanhamento_AAAA-MM-DD.dump.enc -out backup.dump
```

Ele pede a frase-senha. Se der certo, `head -c 5 backup.dump` mostra `PGDMP`. Se a frase estiver errada, aparece `bad decrypt`.

## Restaurar (se um dia precisar)

Crie um projeto novo no Supabase, rode as migrações de `supabase/migrations/` na ordem (01 a 14) e então carregue só os dados:

```
pg_restore --data-only --no-owner --exit-on-error -d "<endereço do projeto novo>" backup.dump
```

Precisa do `pg_restore` (ferramentas de linha de comando do PostgreSQL 17). O roteiro do backup (abrir, listar e carregar os dados numa base com as mesmas tabelas) foi testado num Postgres de teste. Num projeto novo do Supabase há detalhes próprios (por exemplo, contas de login que o projeto novo já criou), então **na hora de restaurar, peça ajuda no chat**: o passo a passo depende do que se perdeu.

## Trocar uma senha ou a frase-senha

- **Senha do `backup_reader`:** no Supabase, SQL Editor: `alter role backup_reader password 'nova senha';` e atualize o segredo `BACKUP_DB_PASSWORD` no GitHub.
- **Frase-senha:** troque o segredo `BACKUP_PASSPHRASE`. As cópias antigas continuam pedindo a frase **antiga**; guarde as duas enquanto houver cópia antiga que você queira poder abrir.

## Limites do plano gratuito do GitHub

2.000 minutos de Actions por mês (o backup gasta uns 2 por dia, cerca de 60 por mês) e 500 MB de Artifacts (o banco é pequeno, então 90 dias cabem com folga).

## Atualizar o arquivo do GitHub (quando o modelo mudar)

No PowerShell, na pasta do projeto:

```
New-Item -ItemType Directory -Force .github\workflows | Out-Null
Copy-Item docs\backup-workflow.yml .github\workflows\backup.yml -Force
```

Depois, `git add .`, `git commit` e `git push` como de costume.
