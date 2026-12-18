# Roadmap

Cada tarefa é uma entrega testável. Ao fim de cada fase há validação antes de seguir.

## Fase 1 — Fundação

- [x] 1.1 Esqueleto: git, Tauri 2 + React + TS estrito + Vite, ESLint, Prettier, Vitest
- [x] 1.2 Layout do editor (barra superior, ferramentas, canvas, painéis), tema escuro, Tailwind + Radix
- [x] 1.3 Modelo de domínio inicial (esquemas Zod, unidades e conversões) com testes
- [x] 1.4 Viewport Konva: zoom no cursor, pan, grade adaptativa, indicador de escala
- [x] 1.5 Importar imagem (diálogo nativo, validação) e exibir como elemento (sem salvar)

## Fase 2 — Editor gráfico

- [x] 2.1 Comandos com desfazer/refazer (histórico dentro da documentStore)
- [x] 2.2 Seleção (clique e retângulo), mover, redimensionar, rotacionar, snap
- [x] 2.3 Painel de camadas e painel de propriedades (entrada em m/cm)
- [x] 2.4 Atalhos de teclado e menu de contexto

## Fase 3 — Persistência

- [x] 3.1 Núcleo: SQLite, migrações, comandos Rust, repositórios TS, testes (ver database.md)
- [x] 3.2 Tela inicial, criar/abrir/renomear/duplicar/excluir, Ctrl+S, imagens no disco
- [x] 3.3 Salvamento automático, indicador, salvar ao fechar, histórico de revisões, backup diário

## Fase 4 — Criação arquitetônica

- [x] 4.1a Paredes: desenhar (grafo, junções L/T/cruz, encaixes, comprimento digitado) — ver walls.md
- [x] 4.1b Paredes: editar (selecionar, arrastar paredes e nós, propriedades, apagar)
- [x] 4.2a Portas e janelas: modelo, vão na parede, desenho, posicionar — ver openings.md
- [x] 4.2b Portas e janelas: arrastar na parede, propriedades, distâncias, inverter
- [x] 4.3a Ambientes: região fechada ou polígono livre, área útil, vínculo com paredes — ver rooms.md
- [x] 4.3b Cotas: ferramenta, encaixes, cotas ligadas, desenho técnico — ver dimensions.md
- [x] 4.4a Móveis: catálogo de símbolos, painel com busca, colocar com R e Esc — ver furniture.md
- [x] 4.4b Móveis: encostar na parede, painel completo (altura, espelhar, medidas do catálogo)
- [x] 4.5a Calibração de escala de imagem: dois pontos, tamanho de 1 px, bloquear camada — ver images.md
- [x] 4.5b Exportação PNG/JPG: tema de impressão, diálogo, comando Rust com diálogo nativo — ver export.md

**MVP = fim da Fase 4.**

## Fases seguintes

## Fase 5 — Serviço local de visão (ver vision.md)

- [x] 5.1 Serviço FastAPI mínimo, setup do ambiente, Rust inicia/para com token, painel Assistente
- [x] 5.2 Detecção de paredes (OpenCV) com testes sintéticos e métricas; rota e comando no Rust
- [x] 5.3 Revisão das sugestões no editor (tracejadas, aceitar/descartar, um Ctrl+Z)
- [x] 5.4 Avaliação com plantas reais (docs/vision-eval.md)
  - [x] 5.4a Script de avaliação contra o gabarito traçado no app (`npm run vision:eval`); resultados do
        OpenCV pendentes das plantas do usuário
  - [x] 5.4a+ Correção do OpenCV: faixa de espessura pela escala e região escolhida
  - [x] Esforço de correção na Projeto8 (`npm run vision:eval-effort`): 0 paredes faltando, 3 móveis a apagar
  - [x] 5.4b SAM 2: não integrado (o OpenCV guiado já não deixa paredes faltando; reavaliar com fotos ou
        desenho à mão)
- [x] 5.4 Descartar sugestões soltas (sem encostar em outra parede), que foram os erros na Projeto8

## Fase 6 — Remover objetos e IA generativa (ver vision.md)

- [x] 6.1 Pincel sobre a imagem e remoção com OpenCV (sem download); imagem nova no projeto, original
      guardada, um Ctrl+Z e "Voltar à original"
- [x] 6.2 LaMa (ONNX, CPU) para móveis grandes sobre textura
  - [x] 6.2a Recorte e colagem em 512 px, escolha do motor (serviço, Rust, painel), instalador com
        SHA-256, testes com modelo falso — sem download
  - [x] 6.2b Modelo baixado e conferido; ~3 s por área, ~1 GB; ganha do OpenCV em móveis e texturas
- [x] 6.3a Render realista de uma vista 3D pelo Google Gemini (chave no chaveiro do sistema, chamada pelo
      Rust, confirmação a cada envio) — testado com servidor e serviço falsos; falta testar com chave real
      (ver render.md) — **parada** (2026-12-17): preferido o fluxo manual com "Copiar pedido para IA"
- [x] 6.3b Botão "Copiar pedido para IA" na exportação 3D (pedido pronto para colar no ChatGPT/Gemini)

## Fase 7 — Visualização 3D (ver 3d.md)

- [x] 7.1 Vista 3D só de leitura: paredes extrudadas com vãos, pisos dos ambientes, órbita, alternar 2D/3D
      (Ctrl+3)
- [x] 7.2 Móveis em blocos por receita (altura do catálogo), batentes, folhas de porta e vidro; câmera
      inicial mais alta
- [x] 7.2b Cores: paredes por ambiente (faces internas) e cor do móvel, salvas no projeto
- [x] 7.3 Caminhar em 1ª pessoa (colisão, teto) e vistas salvas no projeto
- [x] 7.4 Exportar imagem da vista 3D (PNG/JPG, Full HD/4K, câmera atual ou vista salva)
- [x] 7.5a Prancha em PDF: A4/A3, planta em escala real (1:20 a 1:200 ou automática), carimbo, quadro de áreas e escala gráfica (ver sheet.md)
- [x] 7.5b Páginas extras no PDF com as vistas 3D salvas (uma por página, escolha de quais entram)
- [x] 7.6 Fundo claro na vista 3D (lembrado), na exportação e nas páginas de vista do PDF
- [x] 7.7 Prévia do PDF página a página (planta e cada vista 3D)
- [x] 4.4c Catálogo de móveis ampliado, parte 1: sala de jantar e cozinha (+16 itens; ver furniture.md)
- [x] 4.4c parte 2: quarto e banheiro (+14 itens)
- [x] 4.4c parte 3: sala e escritório (+12 itens)
- [x] 4.4c parte 4: área externa, decoração, plantas e garagem (+24 itens; materiais `plant` e `water`)
- [x] 4.2c Tipos de porta: de abrir (1 e 2 folhas), de correr aparente, embutida e de 2 folhas (planta e 3D)
