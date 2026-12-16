# Arquitetura

## Visão geral

```
Tauri 2 (Rust): janela, plugins (dialog, fs com escopo em $APPDATA, sql)
 └─ WebView: React + TS
     UI (features/*) → stores (Zustand) → domain (TS puro)
                    └→ portas (interfaces) → infrastructure (SQLite, arquivos, cliente de IA)
Serviço de visão (Fase 5): Python/FastAPI em 127.0.0.1, com token, opcional; o Rust inicia e faz a ponte
(ver vision.md).
```

### Regras de dependência

- `domain/` é TypeScript puro: não importa React, Konva, Tauri nem Zustand.
- Componentes não fazem SQL, acesso a arquivos ou HTTP: usam portas implementadas em `infrastructure/`.
- O editor funciona sem o serviço de IA.

## Decisões aprovadas (2026-12-13)

| #   | Decisão                                                                                                                                                 | Motivo                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | Unidade interna do documento: **milímetro**; exibição em m/cm                                                                                           | Sem erros de arredondamento; padrão CAD. Zoom e pan existem só na transformação da tela.  |
| 2   | **Documento JSON versionado** (validado por Zod) é a fonte única da composição gráfica; SQLite guarda catálogo, revisões, assets e configurações        | Evita duas cópias do mesmo dado. Integridade referencial validada no domínio.             |
| 3   | Persistência (Fase 3) antes das ferramentas arquitetônicas (Fase 4)                                                                                     | Permite testar as ferramentas salvando projetos reais.                                    |
| 4   | Interface com Tailwind + Radix UI + lucide-react                                                                                                        | Componentes acessíveis (menus, tooltips, diálogos) sem reinventar.                        |
| 5   | IA generativa via API externa (adaptador trocável); local só modelos leves na CPU (OpenCV, SAM 2 tiny, LaMa)                                            | A máquina de desenvolvimento não tem GPU dedicada e tem 7,5 GB de RAM.                    |
| 6   | Vista 3D com **three.js direto** (sem react-three-fiber), alternando com a planta no mesmo espaço; cena derivada do documento, nunca salva (2026-12-15) | Uma dependência, código fácil de seguir; um renderizador por vez poupa a Iris Xe e a RAM. |

## Outras diretrizes

- **Camadas do Konva** são técnicas e fixas: fundo/grade, conteúdo, interação. As camadas do usuário são `Group`s dentro da camada de conteúdo.
- **Paredes** formam um grafo (nós + segmentos). Portas e janelas são paramétricas (`wallId` + distância ao longo da parede).
- **Símbolos de móveis** em path data SVG: o mesmo dado serve ao Konva (`Konva.Path`) e ao exportador SVG.
- **Histórico**: comandos nomeados (`ElementMoved` etc.) aplicados com Immer, guardando patches e patches inversos. Arrastos só geram comando no fim do gesto.
- **Imagens originais são imutáveis**; edições geram novos assets ligados a um `ImageEdit`.
- **Dados do usuário** ficam em `$APPDATA` (`~/.local/share/com.plantastudio.app/`), nunca na pasta do repositório.
- **TypeScript 6.0** (não 7): o `typescript-eslint` ainda não suporta o TS 7.

## Estrutura atual

```
desktop/
  src/
    app/                 App raiz (providers) e integração com o runtime
    components/
      ui/                Peças genéricas: IconButton, Panel, TextField, LengthField
      feedback/          Notificações (Radix Toast)
      layout/            TopBar, StatusBar
    features/
      editor/            EditorScreen, controles de zoom, leitura do cursor
        canvas/          Stage Konva, grade, conteúdo, barra de escala, pan/zoom (ver editor.md)
        viewport/        matemática pura: documento ↔ tela, zoom, grade adaptativa
        selection/       seleção (clique, retângulo), arraste com encaixe, registro das transformações
        shortcuts/       registro de ações (teclado, menu de contexto, janela de atalhos)
        tools/wall/      ferramenta Parede: estado da sequência, encaixe, prévia, teclado
        tools/opening/   ferramentas Porta e Janela: posicionar na parede, prévia
        tools/room/      ferramenta Ambiente: região fechada ou polígono livre
        tools/dimension/ ferramenta Cota: três cliques, encaixes, prévia
        tools/furniture/ ferramenta Móveis: item preso ao cursor, R gira, clique coloca
        tools/calibrate/ calibrar a escala de uma imagem: dois pontos e a distância real
      image-import/      Leitura, validação e importação de imagens
      properties/        Painel de propriedades (projeto, elemento)
      layers/            Painel de camadas
      furniture/         Painel do catálogo de móveis (busca, categorias, miniaturas)
      export/            Exportar imagem: diálogo, prévia, renderização fora da tela (ver export.md)
      sheet/             Prancha em PDF (pdf-lib): diálogo, prévia em SVG, geração do PDF (ver sheet.md)
      view3d/            Vista 3D: three.js, órbita, alternância 2D/3D (ver 3d.md)
      assistant/         Painel Assistente: serviço de visão, detecção e revisão de paredes (ver vision.md)
      projects/          Tela inicial, diálogos de projeto, ações (abrir, salvar, duplicar…) e cabeçalho do editor
    domain/              TS puro (ver domain-model.md)
      units/             mm, conversão m/cm/mm, formatação e leitura de medidas
      model/             esquemas Zod: documento, camadas, elementos; operações sobre rascunho
      commands/          comandos nomeados (unidade do desfazer/refazer)
      images/            formatos e limites de imagens importadas
      geometry/          retângulos envolventes, interseção, encaixe na grade
      walls/             grafo de paredes, portas e janelas (ver walls.md, openings.md)
      rooms/             ambientes: regiões, área útil, vínculo com paredes (ver rooms.md)
      dimensions/        cotas: pontas ligadas, encaixe, desenho (ver dimensions.md)
      furniture/         catálogo de móveis embutido, símbolos, camada (ver furniture.md)
      vision/            paredes detectadas: pixels → mm, criação conectada (ver vision.md)
      scene3d/           cena 3D derivada do documento: prismas e pisos em mm (ver 3d.md)
      persistence/       registros salvos (projeto, revisão, imagem) validados com Zod; regras de nome
      ports/             interfaces para a infraestrutura (ProjectRepository)
    infrastructure/      implementações das portas (ver database.md)
      tauri/             TauriProjectRepository: comandos do processo nativo
      memory/            InMemoryProjectRepository: testes e modo navegador
    lib/                 utilidades sem regra de negócio (ex.: detecção de campo de texto)
    stores/              document (+ histórico), project, selection, viewport, ui, asset, notification (ver editor.md)
    styles/              global.css: Tailwind + tokens de tema
    test/                setup do Vitest e utilitários de renderização
  e2e/                   testes de ponta a ponta (Playwright) — ver "Testes" abaixo
  src-tauri/
    src/                 lib.rs (inicialização), commands.rs (API para a interface), store.rs (SQLite e
                         arquivos), validate.rs (validação de entradas), export.rs (exportar imagem e
                         PDF: diálogo nativo e gravação), render.rs (render realista: chave no
                         chaveiro do sistema e chamada ao Google Gemini), vision.rs (serviço de visão), error.rs, ipc_tests.rs
    migrations/          SQL das migrações do banco
    capabilities/        permissões da janela: core:default, fechar a janela (destroy) e os 18 comandos do app
services/
  vision/                serviço local de visão (Python/FastAPI + OpenCV) — ver vision.md
docs/
```

### Testes

| Tipo                       | Ferramenta                                                | Onde                                              | Comando                                      |
| -------------------------- | --------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------- |
| Unitários e de componentes | Vitest + Testing Library (jsdom)                          | `src/**/*.test.ts(x)`                             | `npm run test` (também em `npm run check`)   |
| Ponta a ponta              | Playwright + Chromium                                     | `desktop/e2e/`                                    | `npm run test:e2e`                           |
| Contrato do repositório    | Vitest                                                    | `src/infrastructure/projectRepositoryContract.ts` | dentro de `npm run test`                     |
| Processo nativo            | `cargo test` (inclui o IPC com runtime simulado do Tauri) | `src-tauri/src/*.rs`                              | `npm run check:rust` (fmt + clippy + testes) |
| Serviço de visão           | pytest                                                    | `services/vision/tests/`                          | `npm run vision:test`                        |

Os de ponta a ponta cobrem o que o jsdom não alcança: canvas Konva, gestos de mouse e teclado. Rodam contra o
servidor de desenvolvimento (reaproveitam o `npm run dev` se estiver aberto). O `@playwright/test` está fixado em
1.65.2 porque usa o Chromium já instalado na máquina; ao atualizar, rode `npx playwright install chromium`.

### Interface

- **Tema:** as cores são variáveis CSS (`--ps-*`) mapeadas para classes Tailwind (`bg-panel`, `text-muted`, `border-line`…). Os componentes nunca usam cores fixas, e um tema claro só precisará redefinir as variáveis.
- **Sem botões fictícios:** a barra de ferramentas recebe cada ferramenta só quando ela funciona. Painéis sem conteúdo mostram o estado real ("Nenhum elemento selecionado").

A pasta `infrastructure/` será criada quando a primeira tarefa precisar delas.
