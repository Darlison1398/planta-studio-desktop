# Exportar imagem (PNG/JPG)

Proposta aprovada na tarefa 4.5 (decisões 3 a 7). Entrega **4.5b**.

## Uso

Botão **Exportar imagem** na barra superior ou **Ctrl+E** (com a vista 3D aberta, os dois exportam a vista 3D: docs/3d.md). O diálogo mostra opções e uma prévia; **Exportar…**
abre o "Salvar como" nativo, com o nome do projeto sugerido. Ao gravar, aviso "Imagem exportada" com nome e
tamanho.

- **Área:** todo o desenho visível (camadas e elementos ocultos não saem), com margem de 5% (mínimo 0,5 m).
  Desenho vazio: Exportar fica desabilitado.
- **Formato:** PNG ou JPG (qualidade 92%, sempre com o tema de impressão: fundo branco).
- **Tamanho (lado maior):** Médio 2000 px, Grande 4000 px (padrão), Muito grande 8000 px. O diálogo mostra o
  tamanho final. A cena é desenhada com lado maior de 1200 px e ampliada (`pixelRatio`): textos e traços
  crescem junto, e a imagem parece igual em qualquer tamanho.
- **Aparência:** Impressão (fundo branco, paredes escuras, pisos suaves) ou Como no editor (só PNG).
- **Incluir:** imagens de referência, cotas, nomes dos ambientes (padrão: sim), grade (padrão: não).

As opções são lembradas durante a sessão.

## Como funciona

- `domain/export/layout.ts`: `exportArea`, `exportLayout`, `exportFileName`, opções e tamanhos.
- `features/export/renderPlan.tsx`: monta um `Stage` oculto (fora da tela) com o mesmo desenho do canvas
  (`DocumentContent`, extraído de `ContentLayer`) dentro de `ContentThemeContext` (tema do conteúdo:
  `canvas/contentTheme.ts`, versões editor e impressão) e gera a imagem com `stage.toBlob`.
- Gravação pelo porto `FileExporter` (`domain/ports/FileExporter.ts`):
  - **App (Tauri):** comando `export_image` (`src-tauri/src/export.rs`). O **Rust abre o diálogo** (plugin
    oficial `tauri-plugin-dialog`, usado só pelo Rust; a janela não tem permissões dele) e grava onde o
    usuário escolheu — o caminho nunca vem do frontend. Aceita só PNG/JPEG, conferidos pelos primeiros
    bytes, até 50 MB; acrescenta a extensão se faltar; nome sugerido sem pastas nem caracteres proibidos;
    gravação atômica (temporário na mesma pasta + renomear). Cancelar o diálogo não é erro.
  - **Navegador (dev:web, e2e):** download comum.

Fora do escopo: PDF, SVG, DXF e escala de impressão no papel (Fase 7).
