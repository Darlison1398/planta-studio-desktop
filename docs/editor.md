# Editor

## Coordenadas

- **Documento:** milímetros. Eixo X para a direita, **Y para baixo** (convenção de tela e do Konva).
- **Tela:** px CSS. `tela = documento × scale + (x, y)` — ver `features/editor/viewport/viewport.ts`.
- **Zoom 100% = 0,1 px/mm** (1 m = 100 px). Limites: 5% a 20 000%.
- O zoom e o pan mudam só a viewport (estado de interface), nunca o documento.

## Navegação

| Ação                                 | Como                                                 |
| ------------------------------------ | ---------------------------------------------------- |
| Zoom no cursor                       | Roda do mouse                                        |
| Mover a vista                        | Botão do meio arrastando, ou Espaço + botão esquerdo |
| Zoom centrado                        | Botões − / + na barra de status                      |
| Voltar a 100% com a origem no centro | Clique no percentual                                 |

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

| Ação                         | Como                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------- |
| Selecionar                   | Clique no elemento                                                           |
| Adicionar/remover da seleção | Shift + clique                                                               |
| Seleção por retângulo        | Arrastar no vazio (seleciona o que o retângulo tocar); com Shift, acrescenta |
| Limpar seleção               | Clique no vazio ou Esc                                                       |
| Mover                        | Arrastar um elemento selecionado (move todos os selecionados)                |
| Mover sem encaixe            | Segurar Alt enquanto arrasta                                                 |
| Redimensionar                | Alças laterais e de canto (cantos mantêm a proporção; Shift alterna)         |
| Girar                        | Alça acima da seleção; encaixa a cada 45° (tolerância de 5°)                 |
| Apagar                       | Delete ou Backspace                                                          |
| Duplicar                     | Ctrl+D (a cópia fica um passo da grade adiante e é selecionada)              |
| Deslocar                     | Setas: um passo da grade (10 mm sem encaixe); Shift+setas: 10×               |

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

## Ações, atalhos e menu de contexto

Todas as ações de teclado ficam num **registro único** (`features/editor/shortcuts/actions.ts`): nome, grupo,
teclas, `run` e `isEnabled`. Desse registro saem:

- o **teclado** — um único ouvinte (`useEditorShortcuts`); ignorado dentro de campos de texto; ação indisponível
  não faz nada; só ações marcadas com `repeat` repetem ao segurar a tecla;
- o **menu de contexto** do canvas (botão direito) — com seleção: Duplicar, Apagar, Trazer para frente, Enviar
  para trás, Enquadrar seleção, Selecionar tudo; sem seleção: Selecionar tudo, Enquadrar tudo, Zoom 100%,
  Desfazer, Refazer. Botão direito sobre um elemento não selecionado o seleciona; sobre o vazio, limpa a seleção;
- a **janela de atalhos** (tecla `?` ou ícone de teclado na barra superior), que também lista os gestos de mouse.

Teclas: letras e números usam a posição física (`code`), então Ctrl+Z funciona em qualquer layout; símbolos
(`?`, `[`, `]`, `=`, `-`) usam o caractere (`key`).

| Grupo        | Ação                                                              | Atalho                          |
| ------------ | ----------------------------------------------------------------- | ------------------------------- |
| Arquivo      | Salvar (funciona até dentro de um campo, que é confirmado antes)  | Ctrl+S                          |
|              | Exportar imagem (da planta ou da vista 3D, a que estiver na tela) | Ctrl+E                          |
|              | Exportar PDF: prancha em escala (ver sheet.md)                    | Ctrl+P                          |
| Ferramentas  | Selecionar / Parede / Porta / Janela / Ambiente / Cota / Móveis   | V / W / D / J / A / M / B       |
| Edição       | Desfazer / Refazer                                                | Ctrl+Z / Ctrl+Shift+Z ou Ctrl+Y |
|              | Duplicar                                                          | Ctrl+D                          |
|              | Apagar                                                            | Delete ou Backspace             |
|              | Deslocar um passo da grade (Shift: 10×)                           | Setas                           |
| Seleção      | Selecionar tudo / Limpar                                          | Ctrl+A / Esc                    |
| Organização  | Trazer para frente / Enviar para trás (dentro da camada)          | Ctrl+] / Ctrl+[                 |
| Visualização | Aumentar / Diminuir zoom                                          | Ctrl+= / Ctrl+−                 |
|              | Zoom 100% com a origem no centro                                  | Ctrl+0                          |
|              | Enquadrar tudo / Enquadrar seleção                                | Shift+1 / Shift+2               |
|              | Alternar planta / vista 3D (ver 3d.md)                            | Ctrl+3                          |
| Ajuda        | Atalhos de teclado                                                | ?                               |

## Ferramentas

`uiStore.tool`: **Selecionar** (padrão), **Parede**, **Porta**, **Janela** (`tools/opening/`, `docs/openings.md`) **Ambiente** (`tools/room/`, `docs/rooms.md`) **Cota** (`tools/dimension/`, `docs/dimensions.md`) ou **Móveis** (`tools/furniture/`, painel `features/furniture/`, `docs/furniture.md`). Fora de Selecionar, a camada de conteúdo do Konva não
escuta o mouse e os cliques vão para a ferramenta. Trocar de ferramenta termina a sequência de paredes; ferramentas
de desenho começam sem seleção. Uso e regras da ferramenta Parede: `docs/walls.md`.

O teclado da ferramenta Parede escuta na fase de **captura**, antes do registro de atalhos: durante uma sequência,
números começam um comprimento digitado, Enter e Esc terminam; com Ctrl a tecla segue para os atalhos.

Paredes selecionadas não usam o Transformer: o arraste é feito à mão (`selection/wallEditing.ts`) com uma
prévia aplicada ao documento exibido, e `canvas/WallSelection.tsx` desenha o destaque e as alças dos cantos.
Uma seleção que mistura imagens e paredes move tudo por esse caminho.

Paredes são desenhadas em duas passadas por camada (traço de todas, depois preenchimento), para o contorno sair
contínuo, sem costuras nas junções.

## Painéis

### Propriedades

- **Nada selecionado → "Projeto":** unidade de medida (m/cm), passo da grade de encaixe e encaixe ligado/desligado.
- **Um elemento:** nome, posição do centro (X/Y), largura/altura (com trava de proporção — preferência da
  sessão, ligada por padrão), rotação (°), opacidade (%) e, para imagens, arquivo, pixels, tamanho de 1 pixel (editável) e Calibrar escala.
- **Vários elementos:** a contagem (edição em grupo ainda não existe).

Campos (`components/ui/TextField.tsx`, `LengthField.tsx`): só alteram o documento ao **confirmar** (Enter ou sair
do campo); Esc descarta. Medidas aceitam o que `parseLength` aceita (`3,5`, `350 cm`, `0,8m`…); sem unidade,
vale a do projeto. Valor inválido mostra a mensagem abaixo do campo e não altera nada. Cada alteração é um comando
desfazível.

### Camadas

Do topo para o fundo, com os elementos de cada camada listados abaixo dela.

| Ação                                  | Como                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| Mostrar/ocultar, bloquear/desbloquear | Ícones de olho e cadeado                                                     |
| Selecionar o conteúdo da camada       | Clique no nome (Shift acrescenta)                                            |
| Selecionar um elemento                | Clique no elemento (Shift alterna)                                           |
| Renomear                              | Duplo clique no nome ou F2; Enter confirma, Esc cancela                      |
| Subir, descer, apagar                 | Botões que aparecem ao passar o mouse (a última camada não pode ser apagada) |

Todas as ações de camada são comandos desfazíveis. Apagar uma camada apaga seus elementos.

## Importação de imagens

Fluxo (`features/image-import/`):

1. O botão da barra de ferramentas abre o seletor de arquivos do sistema (`<input type="file">`; no Linux é o
   seletor GTK). Não exige permissões de sistema de arquivos do Tauri.
2. `readImageFile` valida, nesta ordem: tamanho do arquivo (≤ 50 MB) → formato real pela assinatura dos bytes
   (PNG, JPEG, WEBP — a extensão é ignorada) → decodificação → dimensões (≤ 12 000 px por lado, ≤ 50 MP).
3. A imagem decodificada vai para a `assetStore` (memória da sessão) com um id próprio. O arquivo original não é alterado.
4. Cria-se uma **camada nova no topo**, com o nome do arquivo, contendo um `ImageElement` centralizado na vista.
5. **Escala provisória: 1 px = 1 cm.** A medida real vem da calibração (`docs/images.md`).
6. A vista enquadra a imagem e uma notificação confirma (ou explica o erro).

## Histórico (desfazer/refazer)

- `documentStore.execute(comando)` é **a única forma de alterar o documento**.
- O Immer roda `comando.run` sobre um rascunho e devolve o documento novo + _patches_ (o que mudou) +
  _patches inversos_. O histórico guarda só os patches, nunca cópias do documento.
- Desfazer aplica os inversos; refazer reaplica os patches. Uma operação nova descarta o que foi desfeito.
- Limite: 200 operações. Comando que lança erro ou não muda nada não entra no histórico.
- Em desenvolvimento e testes, o documento é validado (`parseDocument`) após cada comando; um comando que
  quebraria a integridade é recusado.
- Documento e histórico ficam **na mesma store** para mudarem sempre juntos (nunca um sem o outro).
- O histórico vive só na sessão. O que persiste entre sessões são as revisões salvas (Fase 3).
- Assets (imagens decodificadas) não entram no histórico: desfazer uma importação remove a camada e o elemento,
  mas a imagem continua em memória para o refazer funcionar.

Atalhos: Ctrl+Z desfaz; Ctrl+Shift+Z ou Ctrl+Y refaz (ver "Ações, atalhos e menu de contexto").

## Stores

| Store               | Conteúdo                                             | Salvo no projeto?      |
| ------------------- | ---------------------------------------------------- | ---------------------- |
| `documentStore`     | o `ProjectDocument` aberto + histórico (past/future) | o documento, na Fase 3 |
| `viewportStore`     | tamanho do canvas, zoom/pan, cursor em mm            | não                    |
| `selectionStore`    | ids selecionados                                     | não                    |
| `uiStore`           | painéis abertos, trava de proporção                  | não                    |
| `assetStore`        | imagens decodificadas desta sessão                   | os arquivos, na Fase 3 |
| `notificationStore` | mensagens ao usuário                                 | não                    |
