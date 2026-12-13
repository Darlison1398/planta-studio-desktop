# Persistência

Decisões aprovadas em 2026-12-13 (proposta da Fase 3).

## Arquitetura

O frontend **não acessa SQL nem o sistema de arquivos**. O processo Rust do Tauri expõe uma API pequena de
comandos nomeados (`src-tauri/src/commands.rs`); a lógica de persistência fica em `src-tauri/src/store.rs`.

Por que não os plugins oficiais `sql` + `fs`: o plugin SQL não documenta transações a partir do JS (usa pool de
conexões), exigiria `sql:allow-execute` (qualquer SQL vindo da interface) e cria o banco em `AppConfig`, separado das
imagens; o plugin de arquivos não documenta gravação atômica. Com comandos próprios: transações reais (`rusqlite`),
gravação atômica (arquivo temporário + `rename`), permissões mínimas e testes com `cargo test`.

No frontend, a interface `ProjectRepository` (`domain/ports/`) tem duas implementações:
`TauriProjectRepository` (chama os comandos) e `InMemoryProjectRepository` (testes e modo navegador, com aviso de que
nada é salvo em disco). Os mesmos testes de contrato rodam contra a implementação em memória; os testes Rust cobrem as
mesmas regras do lado nativo. Tudo o que volta do Rust é validado com Zod.

## Onde ficam os dados

`~/.local/share/com.plantastudio.app/` (Linux; `$APPDATA` do Tauri):

```
planta-studio.db                      catálogo + documentos (SQLite, WAL, foreign_keys)
projects/<id-do-projeto>/assets/
    <sha256>.<png|jpg|webp>           imagens originais, nunca alteradas
backups/
    planta-studio-AAAA-MM-DD.db       cópia diária do banco (últimas 7)
trash/
    AAAA-MM-DD_<id-do-projeto>/       imagens de projetos excluídos (7 dias)
```

A mesma pasta também recebe dados do navegador embutido (WebKitGTK: `CacheStorage/`, `storage/`, etc.).
O app não lê nem escreve neles.

## Esquema

Ver `src-tauri/migrations/`. Migrações numeradas, embutidas no executável, controladas por `PRAGMA user_version`;
cada uma roda numa transação.

| Tabela               | Conteúdo                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| `projects`           | id (= id do documento), nome (1–200 caracteres), criado, atualizado, aberto por último              |
| `document_revisions` | cada salvamento: projeto, versão do esquema, tipo (`manual`/`auto`), JSON do documento, data        |
| `assets`             | imagens do projeto: id (referenciado por `ImageElement.assetId`), sha256, mime, nome, bytes, pixels |
| `app_settings`       | preferências do app (chave → JSON)                                                                  |

`assets` tem chave primária `(project_id, id)`: ao duplicar um projeto, as cópias mantêm os mesmos ids de asset, e o
documento duplicado continua válido sem reescrita. `UNIQUE (project_id, sha256)` evita duplicar o mesmo arquivo.

## Comandos

`list_projects`, `create_project`, `open_project`, `rename_project`, `duplicate_project`, `delete_project`,
`save_document`, `list_revisions`, `load_revision`, `list_assets`, `import_asset`, `read_asset`.

Cada um é declarado em `build.rs` (manifesto do app) e liberado nominalmente em `capabilities/default.json`.
Argumentos chegam em camelCase do JS; erros voltam como `{ code, message }` com código `not_found`, `invalid`,
`conflict`, `db` ou `io`. `import_asset` recebe um corpo binário `[u32 LE: tamanho do JSON][JSON][bytes]`;
`read_asset` devolve bytes crus (ArrayBuffer). Fora do banco, `export_image` grava a imagem exportada onde
o usuário escolher no diálogo nativo (ver `docs/export.md`).

## Testes

- `src-tauri/src/store.rs` e `validate.rs`: regras de persistência em banco temporário.
- `src-tauri/src/ipc_tests.rs`: os comandos pelo IPC do Tauri (runtime simulado): nomes de argumentos, corpo
  binário, bytes crus, formato dos erros.
- `src/infrastructure/projectRepositoryContract.ts`: as mesmas regras do lado TypeScript, contra o repositório em
  memória; `TauriProjectRepository.test.ts` confere a tradução para os comandos e a validação das respostas.

## Regras

- O Rust guarda o JSON do documento como texto (confere só se é JSON válido e cabe no limite de 50 MB);
  a validação real é `parseDocument` (Zod) ao abrir.
- Retenção: todas as revisões manuais; as **20** automáticas mais recentes por projeto.
- Imagens: o Rust confere de novo formato (assinatura dos bytes), tamanho (≤ 50 MB) e dimensões informadas;
  grava de forma atômica; o mesmo conteúdo no mesmo projeto é reaproveitado.
- Bytes de imagem trafegam como binário bruto no IPC do Tauri (sem base64).
- Excluir projeto: confirmação na interface; apaga do banco e move a pasta de imagens para `trash/`, onde fica
  7 dias. Recuperação manual: o banco do backup do dia anterior + a pasta da lixeira (ver abaixo).
- Manutenção diária, ao abrir o app: backup com `VACUUM INTO` (cópia consistente, gravada num temporário e
  renomeada) se ainda não houver o do dia; mantém os 7 mais recentes; apaga da lixeira o que tem mais de 7 dias.
  Falhas aparecem no terminal e não impedem o app de abrir.
- Desfazer/refazer não é persistido; entre sessões valem as revisões.

## Na interface

`features/projects/projectActions.ts` é a única ponte entre telas e repositório (os componentes só chamam essas
funções; o repositório vem de `services.ts`, trocável nos testes).

| Ação                          | Comportamento                                                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Novo projeto                  | Pede o nome; cria o documento vazio como primeira revisão e abre o editor                                                                                                                               |
| Novo a partir de imagem       | Valida a imagem antes; cria o projeto com o nome do arquivo, importa e salva                                                                                                                            |
| Abrir                         | Usa a revisão mais recente válida (se a última estiver danificada, tenta as anteriores e avisa); recarrega as imagens; histórico do desfazer vazio; enquadra o conteúdo                                 |
| Importar imagem               | O arquivo original vai para o repositório antes de entrar no documento; o mesmo conteúdo reaproveita o asset existente                                                                                  |
| Ctrl+S / botão Salvar         | Revisão `manual`                                                                                                                                                                                        |
| Salvamento automático         | 2 s depois da última alteração do documento, revisão `auto` (`autosave.ts`)                                                                                                                             |
| Fechar a janela               | Se houver alterações, salva antes (`closeGuard.ts`; permissão `core:window:allow-destroy`). Se falhar, a janela fica aberta com aviso; fechar de novo sai sem salvar. No navegador, só pede confirmação |
| Versões salvas                | Lista as revisões; "Restaurar" traz o conteúdo como comando (Ctrl+Z desfaz) e grava como revisão `manual` nova                                                                                          |
| Voltar aos projetos           | Se houver alterações, salva (`auto`) antes; se falhar, continua no editor com o erro                                                                                                                    |
| Renomear / Duplicar / Excluir | Na lista; duplicar usa a última versão salva; excluir pede confirmação                                                                                                                                  |

"Alterações não salvas" compara a identidade do documento com o da última gravação: desfazer até o estado salvo
continua contando como alterado (conservador).

No modo navegador o repositório é o em memória, e a tela inicial avisa que nada é gravado em disco.

Gravações não se sobrepõem: um pedido durante outra gravação espera por ela (uma automática redundante é
descartada). Assim Ctrl+S, salvamento automático e fechar a janela nunca gravam fora de ordem.

## Recuperar um projeto excluído (manual)

1. Feche o app.
2. Copie `backups/planta-studio-<data anterior à exclusão>.db` por cima de `planta-studio.db` (guarde o atual
   antes, e apague `planta-studio.db-wal` e `-shm`).
3. Mova `trash/<data>_<id>` de volta para `projects/<id>`.

Isso volta o banco inteiro àquele dia: alterações feitas depois em outros projetos se perdem.

## Entregas

| Entrega | Conteúdo                                                                                       |
| ------- | ---------------------------------------------------------------------------------------------- |
| 3.1     | Banco, migrações, comandos Rust, repositórios TS, testes (`cargo test` e contrato)             |
| 3.2     | Tela inicial, criar/abrir/renomear/duplicar/excluir, Ctrl+S, imagens no disco                  |
| 3.3     | Salvamento automático (2 s), indicador, salvar ao fechar, histórico de revisões, backup diário |
