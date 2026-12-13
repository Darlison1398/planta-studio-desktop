# Planta Studio

Editor desktop para criação e edição de plantas residenciais (uso pessoal).
Stack: Tauri 2 · React + TypeScript + Vite · Konva · Zustand · Zod · SQLite · (futuro) Python/FastAPI.

Documentação: [arquitetura](docs/architecture.md) · [modelo de domínio](docs/domain-model.md) · [editor](docs/editor.md) · [persistência](docs/database.md) · [roadmap](docs/roadmap.md)

## Pré-requisitos (Ubuntu 24.04)

```bash
# Dependências de sistema do Tauri (WebKitGTK etc.)
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev pkg-config

# Rust (instalação no usuário, sem sudo)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"
```

Node.js 22+ e npm também são necessários.

## Executar

```bash
cd desktop && npm install && cd ..
npm run dev        # abre o app desktop (Tauri + Vite)
npm run dev:web    # só o frontend no navegador, sem recursos nativos
npm run check      # typecheck + lint + formatação + testes unitários
npm run test:e2e   # testes de ponta a ponta no Chromium (Playwright)
npm run check:rust # formatação + clippy + testes do processo nativo (Rust)
npm run build      # gera pacotes .deb / AppImage
```

A primeira execução do `npm run dev` compila as dependências Rust e pode levar alguns minutos.
