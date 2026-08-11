# Direção de produto e design

## Abordagens consideradas

### Theme Name: Oficina Editorial
Very Brief Intro: Um painel operacional com textura de papel, tipografia editorial e acentos de sinalização para unir precisão administrativa e proximidade humana.
Probability: 0.07

### Theme Name: Terminal de Campo
Very Brief Intro: Uma linguagem escura e técnica, com mapas, estados de tarefa e sinais de operação em alto contraste para transmitir urgência e monitoramento.
Probability: 0.04

### Theme Name: Arquivo Cívico
Very Brief Intro: Uma interface clara e institucional, inspirada em formulários públicos e arquivos de serviço, com estrutura modular e foco em legibilidade.
Probability: 0.08

## Abordagem escolhida: Oficina Editorial

### Design Movement
Editorial modernism aplicado a ferramentas internas: uma mistura de documentação de campo, sinalização industrial e dashboards de operação.

### Core Principles
1. Clareza operacional antes de ornamentação: cada ação deve mostrar o que fará, seu estado e sua consequência.
2. Hierarquia por ritmo tipográfico e cor de sinalização, não por excesso de caixas arredondadas.
3. Textura e contexto humano em pequenas doses para reduzir a frieza de um painel administrativo.
4. Estados vazios, mensagens de erro e confirmações são parte do produto, não detalhes posteriores.

### Color Philosophy
A base marfim e grafite cria a sensação de prancheta e documento de serviço. Verde musgo representa disponibilidade e continuidade; âmbar queimado sinaliza atenção sem parecer erro crítico; vermelho ferrugem fica reservado a ações destrutivas e falhas. A cor é funcional: nunca deve competir com a leitura da tabela ou do formulário.

### Layout Paradigm
Estrutura de painel com navegação persistente e conteúdo em faixas assimétricas: um cabeçalho curto de contexto, indicadores compactos e uma área de trabalho dominante para tabelas, agendas e formulários. Modais e drawers devem surgir a partir da tarefa, não empurrar o usuário para uma tela sem contexto.

### Signature Elements
- Linha vertical de status em verde ou âmbar nos registros de técnicos e solicitações.
- Rótulos de seção com estilo de ficha de oficina, combinando caixa alta pequena e numeração discreta.
- Ícone de marca como marcador angular integrado a uma engrenagem mínima.

### Interaction Philosophy
A interface deve confirmar cada mutação com feedback visível, manter o contexto da lista após salvar e permitir cancelar sem perda. Campos inválidos devem explicar o problema no local. Excluir nunca pode ser uma ação silenciosa.

### Animation
Usar transições rápidas de 160–240ms para hover, foco, toasts e abertura de dialogs. Entradas de lista podem ter uma cascata muito discreta. Não animar mudanças de layout importantes; respeitar `prefers-reduced-motion` e manter ações de teclado instantâneas.

### Typography System
Títulos em `Space Grotesk`, com peso 600–700 para criar presença técnica. Corpo, tabelas e formulários em `DM Sans`, pesos 400–600 para leitura prolongada. Labels usam 11–12px, caixa alta e espaçamento de letras moderado; números de KPI usam peso 700 e tamanho alto apenas onde ajudam a decisão.

### Brand Essence
Gestão operacional para equipes que precisam transformar ordens de serviço em execução confiável, com menos retrabalho e mais visibilidade. Personalidade: precisa, humana, resolutiva.

### Brand Voice
Headlines são diretas e orientadas a trabalho; CTAs usam verbos concretos; microcopy explica consequência e próximo passo sem jargão.

Exemplo de headline: `A operação de hoje, em uma leitura.`

Exemplo de CTA: `Adicionar técnico`.

### Wordmark & Logo
Usar o símbolo angular de marcador + engrenagem como assinatura visual; o nome deve aparecer em composição tipográfica própria, com `Space Grotesk` semibold e uma pequena marca âmbar deslocada, evitando um wordmark genérico de fonte padrão.

### Signature Brand Color
Verde oficina `#3F5B4B`, usado para indicar continuidade, disponibilidade e confiança sem recorrer ao azul de software corporativo.

## Critérios de auditoria funcional

A correção será considerada concluída somente quando o aplicativo compilar, os testes automatizados existentes passarem, o fluxo de login e autorização puder ser verificado, e os principais fluxos de cadastro, edição, ativação/desativação, exclusão, busca, filtros e confirmação de técnicos funcionarem com feedback de sucesso e erro. A validação também cobrirá solicitações, EPIs, plantão, ferramentas, veículos e os fluxos administrativos que estiverem disponíveis no código fornecido.
