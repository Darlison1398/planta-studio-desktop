# Editor

## Coordenadas

- **Documento:** milímetros. Eixo X para a direita, **Y para baixo** (convenção de tela e do Konva).
- **Tela:** px CSS. `tela = documento × scale + (x, y)` — ver `features/editor/viewport/viewport.ts`.
- **Zoom 100% = 0,1 px/mm** (1 m = 100 px). Limites: 5% a 20 000%.
- O zoom e o pan mudam só a viewport (estado de interface), nunca o documento.

## Navegação

| Ação | Como |
|---|---|
| Zoom no cursor | Roda do mouse |
| Mover a vista | Botão do meio arrastando, ou Espaço + botão esquerdo |
| Zoom centrado | Botões − / + na barra de status |
| Voltar a 100% com a origem no centro | Clique no percentual |

## Camadas do Konva

Fixas e técnicas (as camadas do usuário serão `Group`s dentro da de conteúdo):

1. **Grade** — um único `Shape` desenhado em coordenadas de tela, sem eventos. Adaptativa:
   o menor passo legível (≥ 10 px) entre 1 cm, 5 cm, 10 cm, 50 cm, 1 m… e linhas de destaque a cada 10 passos.
   Os eixos da origem aparecem em azul.
2. **Conteúdo** — o documento em mm, com a transformação da viewport. Cada camada do usuário é um `Group`
   (camada bloqueada = `listening=false`); cada elemento é desenhado por um componente do seu tipo
   (`canvas/elements/`). O `id` do nó Konva é o id do elemento.
3. **Interação** — em coordenadas de tela (alças com tamanho fixo em qualquer zoom): `Transformer` da seleção e
   retângulo de seleção.

A grade exibida é só referência visual; o passo de encaixe é `settings.gridMm` (snap na 2.2).

## Seleção e transformação

| Ação | Como |
|---|---|
| Selecionar | Clique no elemento |
| Adicionar/remover da seleção | Shift + clique |
| Seleção por retângulo | Arrastar no vazio (seleciona o que o retângulo tocar); com Shift, acrescenta |
| Limpar seleção | Clique no vazio ou Esc |
| Mover | Arrastar um elemento selecionado (move todos os selecionados) |
| Mover sem encaixe | Segurar Alt enquanto arrasta |
| Redimensionar | Alças laterais e de canto (cantos mantêm a proporção; Shift alterna) |
| Girar | Alça acima da seleção; encaixa a cada 45° (tolerância de 5°) |
| Apagar | Delete ou Backspace |

Regras:

- Só são selecionáveis elementos visíveis e desbloqueados em camadas visíveis e desbloqueadas.
- A seleção é estado de interface (`selectionStore`), fora do documento e do histórico. Ids que deixam de existir
  (ex.: após desfazer) são ignorados por `useSelection`.
- **Encaixe na grade (snap):** com `settings.snapToGrid`, o canto superior esquerdo do retângulo envolvente do
  elemento encaixa em múltiplos de `settings.gridMm` (10 cm por padrão). Em seleção múltipla, só o elemento pego
  encaixa; os outros seguem o mesmo deslocamento (`selection/dragSession.ts`), preservando o alinhamento entre eles.
- Durante o gesto, o Konva move os nós diretamente; **só ao soltar** é registrado um único comando
  (`ElementMoved`, `ElementResized` ou `ElementRotated`) para todos os elementos afetados. Gestos sem mudança real
  não entram no histórico.
- O Konva redimensiona via escala; ao soltar, a escala vira largura/altura reais em mm e volta a 1.
- Ângulos são guardados em [0°, 360°), arredondados a 0,000001°.
- O pan (Espaço/botão do meio) é tratado na fase de captura e não chega ao Konva, então nunca move nem seleciona.

## Importação de imagens

Fluxo (`features/image-import/`):

1. O botão da barra de ferramentas abre o seletor de arquivos do sistema (`<input type="file">`; no Linux é o
   seletor GTK). Não exige permissões de sistema de arquivos do Tauri.
2. `readImageFile` valida, nesta ordem: tamanho do arquivo (≤ 50 MB) → formato real pela assinatura dos bytes
   (PNG, JPEG, WEBP — a extensão é ignorada) → decodificação → dimensões (≤ 12 000 px por lado, ≤ 50 MP).
3. A imagem decodificada vai para a `assetStore` (memória da sessão) com um id próprio. O arquivo original não é alterado.
4. Cria-se uma **camada nova no topo**, com o nome do arquivo, contendo um `ImageElement` centralizado na vista.
5. **Escala provisória: 1 px = 1 cm.** A medida real virá da calibração (tarefa 4.5).
6. A vista enquadra a imagem e uma notificação confirma (ou explica o erro).

## Histórico (desfazer/refazer)

- `documentStore.execute(comando)` é **a única forma de alterar o documento**.
- O Immer roda `comando.run` sobre um rascunho e devolve o documento novo + *patches* (o que mudou) +
  *patches inversos*. O histórico guarda só os patches, nunca cópias do documento.
- Desfazer aplica os inversos; refazer reaplica os patches. Uma operação nova descarta o que foi desfeito.
- Limite: 200 operações. Comando que lança erro ou não muda nada não entra no histórico.
- Em desenvolvimento e testes, o documento é validado (`parseDocument`) após cada comando; um comando que
  quebraria a integridade é recusado.
- Documento e histórico ficam **na mesma store** para mudarem sempre juntos (nunca um sem o outro).
- O histórico vive só na sessão. O que persiste entre sessões são as revisões salvas (Fase 3).
- Assets (imagens decodificadas) não entram no histórico: desfazer uma importação remove a camada e o elemento,
  mas a imagem continua em memória para o refazer funcionar.

| Atalho | Ação |
|---|---|
| Ctrl+Z | Desfazer |
| Ctrl+Shift+Z ou Ctrl+Y | Refazer |
| Delete / Backspace | Apagar seleção |
| Esc | Limpar seleção |

Os atalhos usam a posição da tecla (funcionam em qualquer layout) e são ignorados dentro de campos de texto.

## Stores

| Store | Conteúdo | Salvo no projeto? |
|---|---|---|
| `documentStore` | o `ProjectDocument` aberto + histórico (past/future) | o documento, na Fase 3 |
| `viewportStore` | tamanho do canvas, zoom/pan, cursor em mm | não |
| `selectionStore` | ids selecionados | não |
| `uiStore` | painéis abertos | não |
| `assetStore` | imagens decodificadas desta sessão | os arquivos, na Fase 3 |
| `notificationStore` | mensagens ao usuário | não |
