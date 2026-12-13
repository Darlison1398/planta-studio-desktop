//! Testes dos comandos pelo IPC do Tauri (runtime simulado, sem janela): conferem o que os
//! testes de store.rs não alcançam — nomes de argumentos em camelCase vindos do JS, corpo
//! binário de import_asset, bytes crus de read_asset e o formato `{ code, message }` dos erros.

use std::sync::Mutex;

use serde_json::{json, Value};
use tauri::ipc::{CallbackFn, InvokeBody, InvokeResponseBody};
use tauri::test::{
    get_ipc_response, mock_builder, mock_context, noop_assets, MockRuntime, INVOKE_KEY,
};
use tauri::webview::InvokeRequest;
use tauri::{Manager, WebviewWindow, WebviewWindowBuilder};

use crate::commands;
use crate::store::Store;

const P1: &str = "11111111-1111-4111-8111-111111111111";
const A1: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

fn app() -> (tempfile::TempDir, WebviewWindow<MockRuntime>) {
    let dir = tempfile::tempdir().unwrap();
    let app = mock_builder()
        .invoke_handler(tauri::generate_handler![
            commands::list_projects,
            commands::create_project,
            commands::open_project,
            commands::save_document,
            commands::import_asset,
            commands::read_asset,
        ])
        .build(mock_context(noop_assets()))
        .unwrap();
    app.manage(Mutex::new(Store::open(dir.path()).unwrap()));
    let window = WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();
    (dir, window)
}

fn invoke(
    window: &WebviewWindow<MockRuntime>,
    cmd: &str,
    body: InvokeBody,
) -> Result<InvokeResponseBody, Value> {
    get_ipc_response(
        window,
        InvokeRequest {
            cmd: cmd.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: "tauri://localhost".parse().unwrap(),
            body,
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        },
    )
}

fn json_ok(window: &WebviewWindow<MockRuntime>, cmd: &str, args: Value) -> Value {
    invoke(window, cmd, InvokeBody::Json(args))
        .unwrap()
        .deserialize()
        .unwrap()
}

fn doc(marker: u32) -> String {
    format!(r#"{{"schemaVersion":1,"id":"{P1}","marker":{marker}}}"#)
}

#[test]
fn argumentos_em_camel_case_e_respostas_em_camel_case() {
    let (_d, w) = app();
    let created = json_ok(
        &w,
        "create_project",
        json!({ "id": P1, "name": "Casa", "documentJson": doc(0) }),
    );
    assert_eq!(created["name"], "Casa");
    assert!(created["openedAt"].is_string());

    let saved = json_ok(
        &w,
        "save_document",
        json!({ "projectId": P1, "kind": "auto", "documentJson": doc(1) }),
    );
    assert_eq!(saved["kind"], "auto");
    assert_eq!(saved["schemaVersion"], 1);

    let opened = json_ok(&w, "open_project", json!({ "id": P1 }));
    assert_eq!(opened["revision"]["documentJson"], doc(1));
    assert_eq!(opened["revision"]["projectId"], P1);
}

#[test]
fn erros_chegam_como_code_e_message() {
    let (_d, w) = app();
    let error = invoke(&w, "open_project", InvokeBody::Json(json!({ "id": P1 }))).unwrap_err();
    assert_eq!(error["code"], "not_found");
    assert!(error["message"]
        .as_str()
        .unwrap()
        .contains("Projeto não encontrado"));

    let error = invoke(
        &w,
        "open_project",
        InvokeBody::Json(json!({ "id": "../x" })),
    )
    .unwrap_err();
    assert_eq!(error["code"], "invalid");
}

#[test]
fn imagem_vai_e_volta_como_bytes() {
    let (_d, w) = app();
    json_ok(
        &w,
        "create_project",
        json!({ "id": P1, "name": "Casa", "documentJson": doc(0) }),
    );

    let png = b"\x89PNG\r\n\x1a\nbytes".to_vec();
    let meta = json!({ "projectId": P1, "assetId": A1, "fileName": "plantá.png", "widthPx": 6, "heightPx": 4 })
        .to_string()
        .into_bytes();
    let mut body = (meta.len() as u32).to_le_bytes().to_vec();
    body.extend(meta);
    body.extend(&png);
    let asset: Value = invoke(&w, "import_asset", InvokeBody::Raw(body))
        .unwrap()
        .deserialize()
        .unwrap();
    assert_eq!(asset["fileName"], "plantá.png");
    assert_eq!(asset["sizeBytes"], png.len());

    match invoke(
        &w,
        "read_asset",
        InvokeBody::Json(json!({ "projectId": P1, "assetId": A1 })),
    )
    .unwrap()
    {
        InvokeResponseBody::Raw(bytes) => assert_eq!(bytes, png),
        other => panic!("esperava bytes crus, veio {other:?}"),
    }

    let error = invoke(&w, "import_asset", InvokeBody::Json(json!({}))).unwrap_err();
    assert_eq!(error["code"], "invalid");
}
