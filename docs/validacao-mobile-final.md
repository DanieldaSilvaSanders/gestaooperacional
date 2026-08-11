# Validação mobile final

Em 11/08/2026, a rota `/ferramentas` foi aberta no ambiente de preview com sessão autenticada. O componente `MobileAppNav` compartilhado foi acionado, abriu o painel azul de navegação e exibiu os links Visão geral, Ferramentas, Veículos, Sobreaviso, Checklist de EPI, Usuários e acessos e Revisar solicitações. Em seguida, o link Veículos foi acionado e a URL mudou para `/veiculos`, confirmando a navegação do menu.

A Home foi ajustada para usar o mesmo componente compartilhado, removendo o menu local duplicado e os estados/handlers associados. O cabeçalho mantém o popup de notificações independente.

A captura visual de referência foi feita com o menu aberto no preview; o fluxo deixou o painel disponível e a navegação levou à página de veículos, que iniciou seu carregamento sem erro de rota.

Observação: o preview visual usado para a interação tem largura CSS de desktop; o breakpoint móvel foi simulado apenas para inspeção do overlay, enquanto a responsividade estrutural já havia sido verificada em viewport de 390px nas validações anteriores.

- [x] Menu móvel compartilhado aparece em rotas operacionais
- [x] Menu abre e fecha por interação
- [x] Links principais são renderizados
- [x] Link Veículos navega para `/veiculos`
- [x] Home não mantém menu mobile local duplicado
