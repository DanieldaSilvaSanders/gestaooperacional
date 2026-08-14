# Relatório de validação final — Gestão Operacional

## Escopo

Foi auditado o aplicativo full-stack de gestão operacional, com foco no acesso do gestor, cadastro e gestão de técnicos, veículos, manutenções, solicitações administrativas, EPIs, sobreaviso, fotos e acesso público por token.

## Correções principais

- O login do gestor passou a emitir sessão reconhecida pelo backend, removendo a dependência insegura de `localStorage` para liberar áreas administrativas.
- O CRUD de técnicos foi conectado às procedures protegidas: listar, cadastrar, editar, ativar/desativar e remover logicamente.
- O helper de autenticação deixou de sobrescrever nome e email existentes com `null` em cada requisição autenticada.
- Foram adicionados telefone e status ativo ao cadastro de usuários, com migração aditiva aplicada ao banco.
- O acesso público de veículos deixou de usar dados simulados e passou a consultar veículo, fotos e manutenções pelo token validado.
- Uploads de fotos passaram a validar tipo de entidade, existência do vínculo e autorização antes de tocar no armazenamento.
- Manutenções passaram a gerar solicitação administrativa vinculada; o painel central exige data/hora, local e descrição antes de aprovar e agendar.
- O painel central ganhou filtros por tipo de solicitação e o diálogo de aprovação foi tornado controlado para não fechar prematuramente.
- Foram adicionadas galerias de fotos para veículos, manutenções e EPIs, com invalidação do cache após upload.
- O status de EPI `Troca solicitada` passou a ser persistido no EPI específico, sem alterar os demais equipamentos do técnico.
- Foi aplicado tratamento de overflow horizontal às tabelas para uso em telas pequenas.

## Evidências de teste

| Verificação | Resultado |
| --- | --- |
| TypeScript (`pnpm check`) | Aprovado, sem erros |
| Testes automatizados | 7 arquivos, 48 testes aprovados |
| Build de produção (`pnpm build`) | Aprovado; `dist/index.js` gerado |
| Login autenticado do gestor | Validado no navegador |
| CRUD de técnicos | Cadastro, edição, ativação/desativação e remoção QA validados no navegador |
| Solicitação e aprovação de manutenção | Criação, encaminhamento ao painel, exigência de agendamento e aprovação validados |
| Upload e galeria de manutenção | Upload real realizado no navegador; foto exibida na galeria e registros QA removidos ao final |
| Upload e galeria de EPI | Cobertura positiva automatizada e galeria conectada ao frontend |
| Token público inválido | Rejeitado sem dados simulados |
| Telas móveis | Rotas principais capturadas em viewport de 390×844; tabelas com rolagem horizontal e cards empilhados |

## Banco e dados

A documentação operacional de banco está em `docs/operacao-banco.md`. O banco foi inicializado e recebeu somente migrações aditivas e dados reais necessários ao acesso do gestor. Os registros temporários de QA usados na validação foram removidos ao final.

## Limitações residuais

O modelo atual usa autenticação OAuth para técnicos; portanto, redefinição de senha local não é aplicável sem introduzir um provedor de credenciais separado. O módulo de notificações automáticas depende de uma configuração de destinatários e canal de notificação que não foi disponibilizada no ambiente. A tela de sobreaviso usa tabela responsiva em vez de um calendário mensal visual. Esses itens não impedem os fluxos operacionais validados de cadastro, consulta, solicitação, aprovação, manutenção, EPI, fotos e gestão de técnicos.

## Popup operacional

O sino do painel inicial consome `trpc.requests.list` e apresenta solicitações com status `pending` ou `review` como notificações operacionais para o gestor. Cada item e o botão **Abrir central** navegam para `/admin/solicitacoes`, onde o gestor pode filtrar por tipo e decidir a solicitação. Esse popup é um centro de pendências da aplicação; os alertas ao proprietário usam separadamente `notifyOwner` no backend.

O popup foi aberto no navegador autenticado e a navegação para a central foi confirmada no ambiente de execução.
