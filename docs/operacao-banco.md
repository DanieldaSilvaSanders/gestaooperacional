# Operação do banco e acesso administrativo

## Dependências

O aplicativo usa MySQL/TiDB por meio de `DATABASE_URL`, Drizzle ORM e o backend tRPC/Express. O ambiente precisa disponibilizar `DATABASE_URL`, `JWT_SECRET`, `VITE_APP_ID`, `OAUTH_SERVER_URL`, `VITE_OAUTH_PORTAL_URL` e as variáveis de infraestrutura Manus já injetadas pelo ambiente WebDev. O servidor não inicia um banco local: a conexão é criada sob demanda em `server/db.ts`.

## Esquema e migrações

A definição fonte está em `drizzle/schema.ts`. A tabela `users` é a base da autenticação e contém `openId`, `name`, `email`, `phone`, `role`, `active`, `createdAt`, `updatedAt` e `lastSignedIn`. O login administrativo também depende de `adminCredentials`, que relaciona `userId` a `email` e `passwordHash`. As tabelas operacionais de ferramentas, veículos, manutenções, EPIs, solicitações, escalas e fotos ficam no mesmo esquema.

Para uma alteração de schema, o fluxo seguro é atualizar `drizzle/schema.ts`, executar `pnpm drizzle-kit generate`, revisar o SQL gerado e aplicar a migração no banco gerenciado. Não se deve editar a estrutura diretamente sem uma migração correspondente.

## Primeiro gestor

O banco precisa ter ao menos um usuário com `role = 'admin'` e `active = 1`, além de uma linha em `adminCredentials` com um hash bcrypt compatível. O procedimento de provisionamento deve receber a senha somente como entrada segura, gerar o hash bcrypt e persistir apenas o hash; a senha em texto puro não deve ser gravada em arquivos, seeds ou código-fonte.

O login em `/gestor/login` valida `adminCredentials`, busca o usuário em `users` e emite o cookie de sessão assinado pelo `JWT_SECRET`. As rotas administrativas dependem da sessão reconhecida pelo backend; dados em `localStorage` não concedem acesso.

## Preservação de dados de identidade

O helper `upsertUser` atualiza apenas os campos que recebe. Chamadas de autenticação que atualizam somente `lastSignedIn` não podem substituir `name`, `email`, `phone`, `role` ou `active` por `NULL`. Essa regra é importante para que o cadastro e a edição de técnicos permaneçam estáveis após navegações e novas requisições autenticadas.

## Validação operacional

Após a sincronização do banco, executar `pnpm check`, `pnpm test` e `pnpm build`. O fluxo autenticado deve ser validado em `/gestor/login` e `/admin/usuarios`, cobrindo listagem, cadastro, edição, desativação, reativação, remoção lógica e proteção contra acesso de usuários sem papel de gestor.
