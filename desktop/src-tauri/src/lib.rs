mod commands;
mod error;
mod export;
#[cfg(test)]
mod ipc_tests;
mod store;
mod validate;

use std::sync::Mutex;

use tauri::Manager;

/// Ponto de entrada do app.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Diálogo nativo usado só pelo Rust (export_image); a janela não recebe permissões dele.
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // ~/.local/share/com.plantastudio.app no Linux (ver docs/database.md).
            let root = app.path().app_data_dir()?;
            let store = store::Store::open(root)?;
            // Backup e limpeza não impedem o app de abrir: falha vira aviso no terminal.
            match store.daily_maintenance(chrono::Local::now().date_naive()) {
                Ok(report) => eprintln!("[planta-studio] manutenção diária: {report:?}"),
                Err(error) => eprintln!("[planta-studio] manutenção diária falhou: {error}"),
            }
            app.manage(Mutex::new(store));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_projects,
            commands::create_project,
            commands::open_project,
            commands::rename_project,
            commands::duplicate_project,
            commands::delete_project,
            commands::save_document,
            commands::list_revisions,
            commands::load_revision,
            commands::list_assets,
            commands::import_asset,
            commands::read_asset,
            export::export_image,
        ])
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o Planta Studio");
}
