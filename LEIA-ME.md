# Estoque Ala — atualização

## Como instalar
1. Guarde uma cópia da pasta atual (para poder voltar atrás).
2. **Regras do Firestore** (Console do Firebase → Firestore Database → Regras).
   O app agora usa 4 coleções novas: `categories`, `baseItems`, `orders` e `settings`.
   Se as suas regras liberam apenas `items` e `movements`, acrescente um bloco para
   cada coleção nova, usando **a mesma condição** que você já usa em `items`:

       match /categories/{id} { allow read, write: if <sua condição>; }
       match /baseItems/{id}  { allow read, write: if <sua condição>; }
       match /orders/{id}     { allow read, write: if <sua condição>; }
       match /settings/{id}   { allow read, write: if <sua condição>; }

   Se as regras já cobrem todos os documentos (`match /{document=**}`), nada muda.
3. Substitua os arquivos no mesmo endereço de hospedagem. Mantenha o mesmo endereço.
4. Com internet, abra o app, feche e abra de novo em cada aparelho.
   Não é preciso limpar dados nem desinstalar.

## Arquivos
Alterados: `index.html`, `app.js`, `style.css`, `sw.js`
Novos: `comum.js`, `categorias.js`, `catalogo.js`, `itens-base.js`, `fotos.js`,
`pedidos.js`, `relatorios.js`, `reinicio.js`, `xlsx.js`, `LEIA-ME.md`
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
indevido casual, não um usuário com conhecimento técnico: o app não tem login.

## Correções feitas no caminho
- Editar um item com vários lotes apagava os demais.
- Movimentação offline podia ficar sem atualizar o estoque; agora os dois são gravados juntos,
  com o horário em que aconteceram.
- O app instalado não recebia atualizações (cache do service worker).
- O botão + e o aviso de instalação apareciam quando deveriam estar ocultos.
- Ajustes pequenos: textos digitados exibidos com segurança, aspas no CSV, largura em telas estreitas.

## Se precisar voltar à versão anterior
Os dados continuam compatíveis, mas a versão antiga mostra os "ajustes" como entradas.
Para o app antigo voltar aos aparelhos, mude `CACHE_NAME` no `sw.js` antigo (ex.: `-v3`).
