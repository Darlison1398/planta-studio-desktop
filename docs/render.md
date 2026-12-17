# Render realista por IA (tarefa 6.3a)

> **Decisão (2026-12-17):** para uso pessoal, o caminho recomendado é o **manual**: exportar a
> imagem 3D e usar o botão **Copiar pedido para IA** (diálogo Exportar imagem 3D), colando os dois
> no ChatGPT ou no Gemini. É de graça, permite ajustes conversando e não depende de API. No teste
> do usuário, o ChatGPT foi mais fiel à geometria que o Gemini. A integração abaixo fica **parada**
> (funciona só se alguém salvar uma chave; o modelo padrão `gemini-2.5-flash-image` será
> desativado pelo Google em 15/03/2027). Adaptador da OpenAI: não feito.

Transforma uma vista 3D numa imagem com aparência de foto, usando a IA generativa do Google
(Gemini). É opcional: sem chave, o resto do app funciona igual.

## Uso

1. Na vista 3D (Ctrl+3), botão **Render realista** na barra.
2. **Chave:** na primeira vez, crie uma chave em aistudio.google.com ("Get API key"), cole no campo
   e clique **Salvar no chaveiro**. Ela vai para o chaveiro do sistema (GNOME Keyring no Linux),
   nunca para o projeto nem para a interface. **Remover chave** apaga do chaveiro.
3. Escolha a **câmera** (atual ou uma vista salva), a **proporção** (16:9, 4:3, 1:1), o **estilo**
   (Moderno claro, Aconchegante, Escandinavo, Industrial ou só os detalhes) e, se quiser,
   **detalhes** em texto livre. O **modelo** do Google vem preenchido (`gemini-2.5-flash-image`)
   e pode ser trocado se o Google lançar outro.
4. **Continuar…** abre a **confirmação**: a imagem exata que vai ser enviada (1280 px no lado
   maior, JPEG), o texto completo do pedido, o modelo e o aviso de custo. Nada sai do computador
   antes de **Enviar ao Google**.
5. O resultado aparece no diálogo: **Salvar imagem…** grava pelo "Salvar como" (PNG ou JPEG, como o
   Google mandar; WebP vira PNG). **Gerar outra** volta às opções. Erros (chave recusada, cota,
   modelo inexistente, pedido bloqueado) aparecem na confirmação, com **Tentar de novo**.

Opções lembradas durante a sessão. O resultado não fica no projeto.

## O pedido

`domain/render/prompt.ts` monta o texto (em português): descreve a cena (vista de cima sem
telhado, ou interna na caminhada), pede foto realista **mantendo câmera, paredes, portas,
janelas e móveis nas mesmas posições**, materiais e luz natural, o estilo e os detalhes (até 1000
caracteres).

## Como funciona

- Interface → `RenderService` (`domain/ports`): `TauriRenderService` no app; fora dele
  (navegador) o serviço diz que só funciona no app; nos e2e, `FakeRenderService` (ligado por
  `localStorage['planta.fakeRender']`, só em desenvolvimento) devolve a imagem em sépia.
- `src-tauri/src/render.rs`:
  - `render_key_status`, `render_key_set`, `render_key_clear`: crate `keyring` (Secret Service no
    Linux), entrada `planta-studio` / `gemini-api-key`. A chave nunca volta para a interface.
  - `render_image`: corpo binário `[u32 tamanho][JSON {prompt, model, mime}][imagem]`, conferido
    (PNG/JPEG pelos primeiros bytes, até 8 MB, texto 1–4000 caracteres, nome de modelo só com
    `a-z0-9.-_`). Chama `POST .../v1beta/models/{modelo}:generateContent` com a chave no cabeçalho
    `x-goog-api-key` (HTTPS, TLS do sistema), pedindo `TEXT` e `IMAGE`, e devolve a primeira
    imagem da resposta. Limite de 180 s e de 40 MB na resposta.
  - Erros em português: chave recusada (400 "API key"/401/403), modelo não encontrado (404), cota
    (429), falha do Google (5xx), pedido bloqueado (`promptFeedback.blockReason`), resposta só
    com texto (o texto vai na mensagem).

## Testes

- `render.rs`: validação de chave, modelo e corpo; JSON do pedido; leitura da resposta (imagem,
  bloqueio, só texto, imagem inválida); mensagens de erro; chamada HTTP de verdade a um servidor
  local falso (caminho, cabeçalho da chave, erro 429). Teste do chaveiro real numa entrada de
  teste: `cargo test -- --ignored` (passou nesta máquina).
- `domain/render/prompt.test.ts`, `TauriRenderService.test.ts` (corpo binário).
- `e2e/render.spec.ts`: aviso fora do app; com o serviço falso: chave, confirmação mostrando
  imagem e texto antes de enviar, resultado 1280 × 720, salvar, erro com "Tentar de novo".

## Limitações

- **Não testado com uma chave real** (o usuário ainda não tem): formato do pedido e da resposta
  seguem a documentação do Gemini; o nome do modelo pode mudar (por isso é editável).
- A IA pode mexer na geometria apesar do pedido; o resultado é ilustrativo.
- Só o Google por enquanto (o OpenAI pode entrar como outro adaptador em `render.rs`).
- O resultado não é guardado no projeto nem entra no PDF.
- Custo e cota dependem do plano da chave no Google; o app não mostra preço.
