# IdeaFlow

Aplicação pessoal de organização de ideias e projetos, com Node.js, Express, EJS, Prisma e MySQL.

## Requisitos
- Node.js 18 ou superior
- MySQL 8 ou compatível

## Instalação
1. Crie um banco MySQL: `CREATE DATABASE ideaflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
2. Copie `.env.example` para `.env` e ajuste usuário/senha do MySQL.
3. Instale as dependências: `npm install`
4. Configure `SESSION_SECRET` no `.env` com uma chave aleatória longa e exclusiva. Defina também `SEED_ANA_PASSWORD` e `SEED_JOAO_PASSWORD` com as senhas iniciais, apenas no `.env` local ou nos segredos do provedor (nunca as publique).
5. Pare qualquer servidor IdeaFlow em execução e prepare o banco: `npm run db:setup`
6. Inicie: `npm run dev`
7. Acesse `http://localhost:3000`

Para repetir a preparação do banco em uma instalação existente, use `npm run db:setup` depois de configurar o `.env`.

O setup cria os dois perfis e um quadro particular para cada pessoa. Entre com `ana` e a senha inicial escolhida em `SEED_ANA_PASSWORD`, ou `joao` e a senha inicial escolhida em `SEED_JOAO_PASSWORD`. O sistema exige a troca da senha no primeiro acesso. O processo de seed não redefine senhas já alteradas. Sessões separadas funcionam ao mesmo tempo em navegadores/perfis de navegador diferentes; no mesmo navegador, entrar no outro perfil substitui a sessão ativa.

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
A interface carrega Bootstrap, Bootstrap Icons, Chart.js, SortableJS e fontes do Google por CDN, portanto precisa de internet para carregar esses recursos. Para uso em rede pública, configure HTTPS, um `SESSION_SECRET` exclusivo, proteção CSRF e limites de tentativas compartilhados entre processos; as sessões locais são armazenadas no MySQL.
