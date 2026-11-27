# Estoque Ala — atualização

## Como instalar (com login)
Faça nesta ordem. Termine antes de 19/12, quando vencem as regras provisórias.

1. **Sincronize os aparelhos:** abra o app atual com internet em cada um, para enviar o que estiver pendente.
2. **Guarde uma cópia** dos arquivos e das regras atuais.
3. **Ative o login:** console do Firebase → Authentication (Criação → Autenticação) → Começar →
   Método de login → **E-mail/senha** → Ativar → Salvar. Não precisa ativar "link por e-mail".
4. **Cadastre as pessoas:** Authentication → Usuários → **Adicionar usuário** (e-mail e senha inicial).
   Copie o **UID** de cada uma (coluna "UID do usuário").
5. **Publique os arquivos** no GitHub (Add file → Upload files → Commit changes), no mesmo endereço.
6. **Teste:** abra o app, feche e abra de novo, entre com seu usuário e confira os itens.
7. **Publique as regras:** abra `firestore-regras.txt`, troque os textos `COLE_O_UID_...` pelos UIDs
   (entre aspas simples, separados por vírgula; apague as linhas que sobrarem) e cole em
   Firestore Database → Regras → **Publicar**.
8. **Confira:** o app deve continuar mostrando os dados. Peça a cada pessoa que entre.

Até o passo 7 o banco continua aberto, com as regras antigas.

Opcional: em Authentication → Configurações → Ações do usuário, desmarque a criação de contas
(sign-up). As regras já bloqueiam quem não está na lista.

### Depois
- **Nova pessoa:** cadastre o usuário, acrescente o UID nas regras e publique.
- **Retirar acesso:** apague o UID das regras, publique e desative o usuário. Um aparelho que ela
  já usava pode conservar uma cópia local dos dados.
- **Código na tela "não autorizado":** é o UID; acrescente-o às regras.
- Todos os usuários autorizados podem fazer tudo. O reinício do histórico continua pedindo a senha.
- O primeiro acesso precisa de internet. Depois a sessão fica salva no aparelho.
- Antes de **Sair**, esteja online para sincronizar.

## Arquivos
Alterados: `index.html`, `app.js`, `style.css`, `sw.js`
Novos: `comum.js`, `categorias.js`, `catalogo.js`, `itens-base.js`, `fotos.js`,
`pedidos.js`, `relatorios.js`, `reinicio.js`, `xlsx.js`, `login.js`, `firestore-regras.txt`, `LEIA-ME.md`
Sem alteração: `manifest.json`, `icons/`

## Onde estão as funções
| Função | Onde |
|---|---|
| Pedidos | aba **Pedidos** |
| Itens-base | aba **Itens-base** |
| Categorias | botão 🏷️ em **Estoque** ou **Categorias** em **Itens-base** |
| Foto (câmera/galeria) | cadastro e edição de item e de item-base |
| Relatórios e Excel | aba **Relatórios** → **Exportar relatório** |
| Reiniciar histórico | fim da aba **Histórico** |

## Dados (Firebase Firestore, com cópia local para uso offline)
- `items`: estoque (novo campo `note`; fotos continuam dentro do item).
- `movements`: entradas, saídas e ajustes; agora com estoque antes/depois, categoria e unidade.
- `categories` e `baseItems`: só o que você cria, edita ou exclui. As listas iniciais ficam em `catalogo.js`.
- `orders`: pedidos.
- `settings/app`: data do último reinício do histórico.
- Responsável, turno e sugestões dispensadas continuam no navegador.

## Como funciona
**Categorias.** 15 novas, mais as 5 antigas, mantidas para não mexer nos seus itens.
Renomear atualiza os itens. Excluir pede o destino dos itens (outra categoria ou sem categoria).

**Itens-base.** 208 entradas. Alguns nomes aparecem em mais de uma categoria, como na sua lista
(ex.: Manta térmica). Unidade e estoque mínimo iniciais são genéricos (un ou frasco; mínimo 0):
ajuste ao adicionar ao estoque.

**Fotos.** No celular/tablet, "Tirar foto" abre a câmera do aparelho; no computador, usa a webcam
(requer permissão e HTTPS). A imagem é reduzida para até 400×400.

**Pedidos.** Numeração sequencial. Confirmar a entrega **não** soma ao estoque.
Se dois aparelhos criarem pedidos offline, os números podem se repetir.

**Alertas.** Zerado = SEM ESTOQUE; igual ou abaixo do mínimo = ESTOQUE BAIXO (critério que o app já
usava); até o dobro do mínimo = ATENÇÃO.

**Relatórios.** Semana de segunda a domingo, mês ou período livre. Consumo = soma das saídas.
Estoque final = inicial + entradas − saídas ± ajustes. Ajuste é o estoque inicial de um cadastro ou
uma correção manual. Para registros anteriores à atualização, o estoque inicial/final é estimado a
partir do estoque atual e pode divergir se houve correções manuais. Totais gerais somam unidades
diferentes. O arquivo Excel tem as abas Resumo, Por item, Por dia e Movimentações.
O histórico e o CSV antigos continuam limitados às 500 movimentações mais recentes.

**Reinício do histórico.** Aviso → senha → confirmação final. Grava a data de início do novo período;
histórico, consumo, sugestões e relatórios passam a considerar só o que vier depois. Os registros
antigos **permanecem no banco**, apenas deixam de aparecer. Estoque, itens, categorias, itens-base,
fotos e pedidos não são tocados.
A senha não aparece na tela (o código guarda só um resumo dela), mas essa proteção evita uso
indevido casual; um usuário autorizado com conhecimento técnico conseguiria contorná-la.

## Correções feitas no caminho
- Editar um item com vários lotes apagava os demais.
- Movimentação offline podia ficar sem atualizar o estoque; agora os dois são gravados juntos,
  com o horário em que aconteceram.
- O app instalado não recebia atualizações (cache do service worker).
- O botão + e o aviso de instalação apareciam quando deveriam estar ocultos.
- Ajustes pequenos: textos digitados exibidos com segurança, aspas no CSV, largura em telas estreitas.

## Se precisar voltar à versão anterior
Os dados continuam compatíveis, mas a versão antiga mostra os "ajustes" como entradas.
Para o app antigo voltar aos aparelhos, mude `CACHE_NAME` no `sw.js` antigo (ex.: `-v4`) e restaure as regras anteriores.
