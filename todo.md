# Gestão Operacional - TODO

## Autenticação e Controle de Acesso
- [x] Autenticação com OAuth Manus
- [x] Dois perfis: Gestor (admin) e Técnico (user)
- [x] Controle de acesso por papel em procedures tRPC
- [x] Tela de login com branding completo
- [x] Logout e gerenciamento de sessão

## Painel Admin - Gestão de Usuários
- [x] Criar novo técnico com email
- [x] Editar informações do técnico
- [ ] Redefinir credenciais do técnico
- [x] Excluir técnico (soft delete com flag active)
- [x] Listar todos os técnicos com status
- [x] Página /admin/usuarios completa

## Módulo de Estoque de Ferramentas
- [x] Schema de banco para ferramentas
- [x] Procedures tRPC para CRUD
- [x] Observações públicas (visíveis ao técnico)
- [x] Observações privadas (invisíveis ao técnico)
- [ ] Página /ferramentas com tabela de ferramentas
- [ ] Formulário de cadastro de ferramenta
- [ ] Edição inline de ferramentas
- [ ] Adição de observações públicas
- [ ] Testes de privacidade de observações privadas

## Módulo de Veículos
- [x] Schema de banco para veículos
- [x] Procedures tRPC para CRUD
- [x] Token de acesso compartilhado
- [x] Upload de fotos via S3
- [ ] Página /veiculos com tabela de veículos
- [ ] Formulário de cadastro de veículo
- [ ] Edição inline de veículos
- [ ] Visualização de fotos do veículo
- [ ] Adição de notas/observações compartilhadas
- [ ] Link de acesso público para técnico

## Módulo de Manutenção
- [x] Schema de banco para manutenções
- [x] Procedures tRPC para criar, agendar, completar, recusar
- [ ] Solicitação de manutenção pelo técnico
- [ ] Agendamento de manutenção pelo gestor
- [ ] Upload de fotos da manutenção
- [ ] Visualização do histórico de manutenção por veículo
- [ ] Status: pending, scheduled, completed, rejected, review

## Módulo de Sobreaviso
- [x] Schema de banco para escalas de sobreaviso
- [x] Procedures tRPC para CRUD de escalas
- [x] Procedures tRPC para solicitação de troca
- [ ] Página /sobreaviso com calendário de escalas
- [ ] Visualização de escalas do técnico
- [ ] Solicitação de troca com motivo e técnico substituto
- [ ] Adição de observações nas escalas

## Módulo de EPI
- [x] Schema de banco para EPIs
- [x] Procedures tRPC para CRUD
- [ ] Página /epis com checklist de EPIs
- [ ] Visualização de EPIs do técnico
- [ ] Adição de observações e fotos
- [ ] Solicitação de troca de EPI
- [ ] Status: Em uso, Revisão, Troca solicitada

## Painel Administrativo Centralizado
- [x] Schema para solicitações (requests)
- [x] Procedures tRPC para listar e atualizar status
- [ ] Página /admin/solicitacoes com todas as solicitações pendentes
- [ ] Filtros por tipo: manutenção, sobreaviso, EPI
- [ ] Ações: confirmar, recusar, analisar
- [ ] Resposta com nota do gestor
- [ ] Status: pending, approved, rejected, review

## Upload e Armazenamento de Fotos
- [x] Integração com S3 via storagePut
- [x] Schema para fotos com entityType e entityId
- [x] Procedures tRPC para upload e listagem
- [ ] Upload de fotos em veículos
- [ ] Upload de fotos em manutenções
- [ ] Upload de fotos em EPIs
- [ ] Visualização de fotos em galeria

## Notificações Automáticas
- [ ] Notificação quando técnico cria solicitação
- [ ] Notificação quando gestor aprova solicitação
- [ ] Notificação quando gestor recusa solicitação
- [ ] Notificação quando gestor deixa em análise
- [ ] Integração com API de notificações Manus
- [ ] Toast/popup de notificações no frontend

## Interface Frontend
- [x] Tela de login com branding
- [x] Sidebar de navegação para desktop
- [x] Header com data, saudação e notificações
- [x] Painel de visão geral (overview) com estatísticas
- [x] Cards de estatísticas: ferramentas, veículos, manutenções, solicitações
- [x] Acessos rápidos aos módulos
- [ ] Responsividade mobile completa
- [ ] Menu mobile com sidebar colapsível
- [ ] Temas de cores consistentes
- [ ] Animações suaves

## Testes
- [x] Testes de permissão para admin vs user
- [x] Testes de CRUD para ferramentas
- [x] Testes de privacidade de observações privadas
- [x] Testes de procedures admin-only
- [ ] Testes de fluxo de solicitações cobrindo criação, listagem e updateStatus
- [ ] Testes de upload de fotos cobrindo photos.upload/photos.list
- [ ] Testes de notificações automáticas

## Otimizações e Refinamentos
- [ ] Validação de entrada em todos os formulários
- [ ] Tratamento de erros completo
- [ ] Loading states em todas as operações
- [ ] Confirmação de ações destrutivas
- [ ] Paginação para listas grandes
- [ ] Cache de queries tRPC
- [ ] Otimização de performance

- [x] Compactar e entregar o código completo atualizado do site para download
- [x] Verificar que o arquivo ZIP não inclui segredos, dependências instaladas ou artefatos temporários

## Histórico de exportações
- Solicitação recebida em 2026-08-11: exportação do projeto completo em ZIP

Fecha esta solicitação após a criação e validação do arquivo ZIP.

- [x] Remover credenciais hardcoded do frontend e validar login de gestor pelo backend
- [x] Regenerar e auditar o ZIP após sanitização
- [x] Entregar o ZIP validado como anexo para download

- [x] Alinhar validação do login com o hash bcrypt salvo no banco, mantendo compatibilidade legada
- [x] Adicionar teste automatizado para autenticação de gestor com credenciais válidas e inválidas
- [x] Testar o login do gestor e entregar o arquivo ZIP final como anexo
- [x] Corrigir sessão do gestor: login administrativo deve emitir cookie reconhecido pelo backend, não apenas localStorage
- [x] Implementar CRUD real de técnicos no backend (listar, cadastrar, editar, ativar/desativar e remover com proteção)
- [x] Conectar a tela de usuários às mutações tRPC e exibir feedback de sucesso/erro
- [x] Alinhar campos exibidos na tela de técnicos ao esquema real de usuários
- [x] Corrigir o fallback de autenticação do frontend para não liberar rotas administrativas por estado local falsificável
- [x] Adicionar testes unitários para autorização e validação do gerenciamento de técnicos
- [x] Validar build, testes, rotas e fluxos críticos no navegador
- [x] Corrigir falhas de infraestrutura identificadas na suíte de testes e documentar dependências de banco
- [x] Provisionar o primeiro acesso de gestor no banco vazio para habilitar o login operacional
- [x] Corrigir os dados de identificação do primeiro gestor persistidos como nulos
- [x] Impedir que o upsert de autenticação sobrescreva nome e email existentes com nulo
- [x] Remover o registro temporário de QA criado durante o teste autenticado
- [x] Documentar dependências de banco, migrações e provisionamento inicial do gestor/admin
