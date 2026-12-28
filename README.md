# IdeaFlow

Aplicação pessoal de organização de ideias e projetos, com Node.js, Express, EJS, Prisma e PostgreSQL no Supabase.

## Requisitos
- Node.js 18 ou superior
- Projeto PostgreSQL no Supabase

## Instalação
1. No Supabase, abra **Project Settings → Database → Connect**. Copie a URL do **Session pooler** para `DATABASE_URL` (porta 6543 e `?pgbouncer=true`) e a URL **Direct connection** para `DIRECT_URL`. Substitua as senhas de exemplo; codifique caracteres especiais da senha como URL-encoding.
2. Copie `.env.example` para `.env` e mantenha os segredos apenas nesse arquivo local, que não deve ser enviado ao Git.
3. Instale as dependências: `npm install`
4. Configure `SESSION_SECRET` no `.env` com uma chave aleatória longa e exclusiva. Defina também `SEED_ANA_PASSWORD` e `SEED_JOAO_PASSWORD` com as senhas iniciais, apenas no `.env` local ou nos segredos do provedor (nunca as publique).
5. Pare qualquer servidor IdeaFlow em execução.
6. Inicie o projeto: `npm run dev` (o banco será criado/atualizado e o seed será executado automaticamente antes do servidor iniciar)
7. Acesse `http://localhost:3000`

Também é possível preparar o banco separadamente com `npm run db:setup`.

`npm run db:setup` cria/atualiza o schema PostgreSQL e executa o seed. Se você já tinha dados em MySQL, siga a seção **Migração de dados MySQL** antes do seed. Não execute o seed se as contas já foram copiadas.

O setup cria os dois perfis e um quadro particular para cada pessoa. Entre com `ana` e a senha inicial escolhida em `SEED_ANA_PASSWORD`, ou `joao` e a senha inicial escolhida em `SEED_JOAO_PASSWORD`. O sistema exige a troca da senha no primeiro acesso. O processo de seed não redefine senhas já alteradas. Sessões, perfis e dados de aplicação são armazenados no PostgreSQL do Supabase.

## Migração de dados MySQL

Faça backup do banco MySQL original antes de migrar. Configure `SOURCE_DATABASE_URL` no `.env` com o MySQL de origem; mantenha `DIRECT_URL` apontando ao Supabase. A URL de destino precisa estar acessível pela conexão direta do Supabase. Em seguida:

1. Rode `npx prisma db push` para criar o schema vazio no Supabase.
2. Confira no painel do Supabase que as tabelas da aplicação estão vazias.
3. Rode `npm run db:migrate:mysql`. O script copia os registros em transação e aborta se detectar tabelas de destino já preenchidas, evitando duplicação. As sessões de login não são copiadas; todos precisarão autenticar novamente.
4. Confirme os totais e os dados no Supabase antes de trocar o tráfego para a nova implantação. Mantenha o MySQL original intacto como backup até validar a migração.

O script de cópia foi preparado para tabelas que seguem os nomes e schema padrão deste Prisma (MySQL legado). Não execute duas migrações simultaneamente.

## Publicação no Render

O arquivo `render.yaml` configura o web service: `npm ci`, geração do Prisma Client, aplicação do schema no pre-deploy e `npm start`. Crie um **Blueprint** no Render apontando para este repositório. Nos prompts do Blueprint, preencha `DATABASE_URL` com a URL **Session pooler** do Supabase e `DIRECT_URL` com a URL **Direct connection**; informe também `SEED_ANA_PASSWORD` e `SEED_JOAO_PASSWORD` fortes e exclusivas. O `SESSION_SECRET` é gerado pelo Render. O schema é aplicado no deploy, mas o seed não é executado automaticamente; crie as duas contas uma única vez localmente com `npm run db:seed` apontando para o Supabase, ou execute o comando pela shell do Render após o primeiro deploy. Para preservar dados já migrados, não rode o seed antes de copiar o banco antigo.

Os valores `SUPABASE_SECRET_KEY`/publishable key não substituem `DATABASE_URL` nem são usados pelo Prisma. Nunca exponha chaves secretas Supabase em código do navegador ou no Git.

## Estrutura
- `server.js`: configuração e inicialização do Express
- `src/controllers`: regras das telas e operações
- `src/routes`: rotas HTTP
- `src/services`: serviços reutilizáveis
- `src/config`: conexão Prisma
- `views`: templates EJS
- `public`: CSS e JavaScript do navegador
- `prisma/schema.prisma`: estrutura do banco

## Funcionalidades
- Dashboard com indicadores e gráficos
- Quadro Kanban com drag-and-drop
- Cadastro, edição, detalhes e exclusão de ideias
- Categoria, prioridade, prazo e etapa
- Checklist, comentários e histórico
- Busca de ideias
- Login individual para Ana Julia e Joao Miguel, sessões independentes simultâneas, quadros e dados privados por perfil
- Troca obrigatória da senha inicial no primeiro acesso e opção para alterá-la depois
- Agenda semanal com tarefas, compromissos, anotações, rotinas recorrentes e resumo diário ao entrar
- Criação, personalização e exclusão segura de etapas do Kanban (as ideias podem ser transferidas antes de excluir uma etapa)
- Perfil local, nome do espaço, tema claro/escuro e cor de destaque em **Perfil e aparência**
- Interface adaptável a telas pequenas, com diálogos para configurar etapas

## Observações
A interface carrega Bootstrap, Bootstrap Icons, Chart.js, SortableJS e fontes do Google por CDN, portanto precisa de internet para carregar esses recursos. Para uso em rede pública, configure HTTPS, um `SESSION_SECRET` exclusivo, proteção CSRF e limites de tentativas compartilhados entre processos.
