# Gestão Operacional - Sistema Web de Gestão de Equipes Técnicas

Um sistema web completo e elegante para gerenciar operações de equipes técnicas, com controle de estoque, veículos, escalas de sobreaviso, EPIs e solicitações centralizadas.

## 🎯 Visão Geral

**Gestão Operacional** é uma plataforma profissional que centraliza todos os aspectos da operação técnica em um único lugar:

- **Autenticação por perfis**: Gestor (admin) e Técnico (user) com controle de acesso granular
- **Módulo de Estoque**: Gerenciamento de ferramentas com observações públicas e privadas
- **Módulo de Veículos**: Frota com fotos, notas compartilhadas e histórico de manutenção
- **Módulo de Sobreaviso**: Calendário de escalas com solicitações de troca
- **Módulo de EPI**: Checklist de equipamentos de proteção individual
- **Painel Administrativo**: Centralização de todas as solicitações pendentes
- **Upload de Fotos**: Integração com S3 para armazenamento seguro

## 🏗️ Arquitetura

### Stack Tecnológico

- **Frontend**: React 19 + Tailwind CSS 4 + TypeScript
- **Backend**: Express 4 + tRPC 11 + Node.js
- **Banco de Dados**: MySQL/TiDB com Drizzle ORM
- **Autenticação**: Manus OAuth
- **Armazenamento**: AWS S3
- **Testes**: Vitest

### Estrutura do Projeto

```
gestao-operacional-app/
├── client/                    # Frontend React
│   ├── src/
│   │   ├── pages/            # Páginas principais
│   │   ├── components/       # Componentes reutilizáveis
│   │   ├── lib/              # Utilitários (tRPC, etc)
│   │   └── App.tsx           # Roteamento
│   └── public/               # Arquivos estáticos
├── server/                    # Backend Express
│   ├── routers.ts            # Procedures tRPC
│   ├── db.ts                 # Query helpers
│   ├── storage.ts            # S3 integration
│   └── *.test.ts             # Testes
├── drizzle/                   # Schema e migrações
│   ├── schema.ts             # Definição de tabelas
│   └── migrations/           # SQL migrations
└── shared/                    # Código compartilhado
    ├── types.ts              # Tipos exportados
    └── const.ts              # Constantes
```

## 📊 Schema de Banco de Dados

### Tabelas Principais

**users** - Usuários do sistema
- id (int, PK)
- openId (varchar, unique) - ID do OAuth
- name, email, loginMethod
- role (enum: 'user', 'admin')
- active (boolean)
- createdAt, updatedAt, lastSignedIn

**tools** - Ferramentas vinculadas a técnicos
- id (int, PK)
- technicianId (int)
- name, serialNumber, condition
- publicNote (text) - Visível ao técnico
- privateNote (text) - Invisível ao técnico
- createdAt

**vehicles** - Veículos da frota
- id (int, PK)
- technicianId (int)
- plate, model, year
- accessToken (varchar) - Link compartilhado
- notes (text)
- createdAt

**maintenances** - Solicitações de manutenção
- id (int, PK)
- vehicleId, technicianId (int)
- status (enum: 'pending', 'scheduled', 'completed', 'rejected', 'review')
- requestNote, scheduledAt, location, serviceDescription
- createdAt

**onCall** - Escalas de sobreaviso
- id (int, PK)
- technicianId (int)
- day (timestamp)
- shift, notes
- createdAt

**requests** - Solicitações centralizadas
- id (int, PK)
- type (enum: 'oncall', 'epi', 'maintenance')
- technicianId (int)
- status (enum: 'pending', 'approved', 'rejected', 'review')
- reason, targetDate, swapWithTechnicianId, responseNote
- createdAt, updatedAt

**epis** - Equipamentos de proteção individual
- id (int, PK)
- technicianId (int)
- name, status
- note (text)
- createdAt

**photos** - Fotos de veículos, manutenções e EPIs
- id (int, PK)
- entityType (varchar) - 'vehicle', 'maintenance', 'epi'
- entityId (int)
- url, fileKey (S3)
- createdAt

## 🔐 Controle de Acesso

### Procedures Protegidas

**adminProcedure** - Apenas gestores (admin)
- Criar, editar, deletar técnicos
- Criar, editar, deletar ferramentas
- Criar, editar, deletar veículos
- Agendar manutenções
- Gerenciar escalas de sobreaviso
- Criar EPIs
- Aprovar/recusar solicitações

**protectedProcedure** - Qualquer usuário autenticado
- Visualizar dados próprios
- Adicionar observações
- Criar solicitações
- Visualizar solicitações

### Privacidade de Dados

**Observações Privadas**: Campo `privateNote` em ferramentas é:
- ✅ Visível ao gestor em todas as telas
- ❌ Nunca retornado ao técnico (setado como null no frontend)
- ❌ Nunca acessível via API para técnicos

Implementação:
```typescript
// Backend: Procedure retorna null para técnicos
if (ctx.user.role === "admin") return rows;
return rows.map(r => ({ ...r, privateNote: null }));

// Frontend: Coluna ocultada condicionalmente
{isAdmin && <TableCell>{tool.privateNote}</TableCell>}
```

## 🎨 Interface de Usuário

### Tela de Login
- Branding "Gestão Operacional" (GO)
- Dois botões de acesso: OAuth e Acesso do Gestor
- Design responsivo com tema escuro profissional
- Cores: Azul marinho (#10213f) + Amarelo-limão (#d9f36a)

### Dashboard Principal (Após Login)
- **Sidebar**: Navegação por módulos (desktop)
- **Header**: Data, saudação personalizada, notificações
- **Painel de Visão Geral**: 4 cards com estatísticas
- **Acessos Rápidos**: Links para ações frequentes
- **Atividade Recente**: Feed de últimas ações
- **Central do Gestor**: Solicitações pendentes (admin)

### Módulos Principais
1. **Ferramentas** (/ferramentas) - CRUD com observações
2. **Veículos** (/veiculos) - Frota com fotos e manutenção
3. **Sobreaviso** (/sobreaviso) - Calendário de escalas
4. **EPIs** (/epis) - Checklist de equipamentos
5. **Admin - Usuários** (/admin/usuarios) - Gestão de técnicos
6. **Admin - Solicitações** (/admin/solicitacoes) - Painel centralizado

## 🔌 API tRPC

### Routers Disponíveis

```typescript
// Autenticação
auth.me                    // Usuário atual
auth.logout                // Logout

// Dashboard
dashboard.overview         // Estatísticas

// Usuários
users.list                 // Listar técnicos

// Ferramentas
tools.list                 // Listar ferramentas
tools.create               // Criar (admin)
tools.update               // Editar (admin)
tools.delete               // Deletar (admin)
tools.addObservation       // Adicionar observação pública

// Veículos
vehicles.list              // Listar veículos
vehicles.create            // Criar (admin)
vehicles.update            // Editar (admin)
vehicles.delete            // Deletar (admin)
vehicles.addNote           // Adicionar nota
vehicles.getPhotos         // Fotos do veículo
vehicles.maintenances      // Histórico de manutenção
vehicles.createMaintenance // Solicitar manutenção
vehicles.scheduleMaintenance // Agendar (admin)
vehicles.completeMaintenance // Completar (admin)
vehicles.rejectMaintenance // Recusar (admin)

// Sobreaviso
onCall.list                // Listar escalas
onCall.create              // Criar (admin)
onCall.update              // Editar (admin)
onCall.delete              // Deletar (admin)
onCall.addNote             // Adicionar observação
onCall.requestSwap         // Solicitar troca
onCall.swapRequests        // Listar solicitações de troca

// EPIs
epis.list                  // Listar EPIs
epis.create                // Criar (admin)
epis.update                // Editar
epis.delete                // Deletar (admin)
epis.requestSwap           // Solicitar troca

// Solicitações
requests.list              // Listar solicitações
requests.create            // Criar solicitação
requests.updateStatus      // Atualizar status (admin)

// Fotos
photos.upload              // Upload (S3)
photos.list                // Listar fotos
```

## 🧪 Testes

### Cobertura de Testes

✅ **36 testes passando**:
- Testes de permissão (admin vs user)
- Testes de CRUD para ferramentas
- Testes de privacidade de observações privadas
- Testes de procedures admin-only
- Testes de logout

### Executar Testes

```bash
pnpm test
```

## 🚀 Como Usar

### Desenvolvimento

1. **Instalar dependências**:
   ```bash
   pnpm install
   ```

2. **Iniciar servidor de desenvolvimento**:
   ```bash
   pnpm dev
   ```

3. **Acessar**:
   - Frontend: http://localhost:3000
   - API tRPC: http://localhost:3000/api/trpc

4. **Executar testes**:
   ```bash
   pnpm test
   ```

### Build para Produção

```bash
pnpm build
pnpm start
```

## 📝 Fluxos Principais

### Fluxo de Autenticação
1. Usuário clica em "Entrar com minha conta"
2. Redirecionado para OAuth Manus
3. Após autenticação, retorna com session cookie
4. Acesso a `auth.me` para obter dados do usuário
5. Redirecionamento baseado em role (admin/user)

### Fluxo de Solicitação de Manutenção
1. Técnico visualiza veículo em /veiculos
2. Clica em "Solicitar Manutenção"
3. Preenche formulário com descrição
4. Solicitação criada com status "pending"
5. Gestor vê em /admin/solicitacoes
6. Gestor agenda, completa ou recusa
7. Técnico recebe atualização

### Fluxo de Troca de Sobreaviso
1. Técnico visualiza escala em /sobreaviso
2. Clica em "Solicitar Troca"
3. Preenche motivo, data e técnico substituto
4. Solicitação criada com type "oncall"
5. Gestor aprova ou recusa em /admin/solicitacoes
6. Técnico recebe resposta

## 🔧 Configuração

### Variáveis de Ambiente

Todas as variáveis são gerenciadas automaticamente:
- `DATABASE_URL` - Conexão MySQL
- `JWT_SECRET` - Assinatura de cookies
- `VITE_APP_ID` - ID da aplicação OAuth
- `OAUTH_SERVER_URL` - Base URL do OAuth
- `VITE_OAUTH_PORTAL_URL` - Portal de login
- `BUILT_IN_FORGE_API_URL` - API Manus
- `BUILT_IN_FORGE_API_KEY` - Token API Manus

### Upload de Fotos (S3)

Fotos são armazenadas em S3 com estrutura:
```
{userId}/{entityType}/{timestamp}-{fileName}
```

Exemplo: `123/vehicle/1691234567890-foto-veiculo.jpg`

## 📱 Responsividade

- **Desktop**: Layout completo com sidebar + conteúdo
- **Tablet**: Sidebar colapsível + conteúdo responsivo
- **Mobile**: Menu hambúrguer + layout em coluna única

## 🎯 Próximos Passos

Funcionalidades planejadas para futuras versões:
- [ ] Notificações automáticas por email/push
- [ ] Relatórios e analytics
- [ ] Integração com sistemas de GPS
- [ ] App mobile nativa
- [ ] Sincronização offline
- [ ] Webhooks para integrações externas

## 📄 Licença

MIT

## 👥 Suporte

Para dúvidas ou problemas, consulte a documentação do projeto ou abra uma issue.

---

**Desenvolvido com ❤️ para equipes técnicas profissionais.**
