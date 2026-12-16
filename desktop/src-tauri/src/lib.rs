mod commands;
mod error;
mod export;
#[cfg(test)]
mod ipc_tests;
mod render;
mod store;
mod validate;
mod vision;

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
            app.manage(vision::VisionState::new(vision::default_launch()));
            app.manage(render::RenderState::system());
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
            vision::vision_status,
            vision::vision_start,
            vision::vision_stop,
            vision::vision_detect_walls,
            vision::vision_remove_objects,
            render::render_key_status,
            render::render_key_set,
            render::render_key_clear,
            render::render_image,
        ])
        .build(tauri::generate_context!())
        .expect("falha ao iniciar o Planta Studio")
        .run(|app, event| {
            // Ao sair, encerra o serviço de visão (ele também sai sozinho se o stdin fechar).
            if let tauri::RunEvent::Exit = event {
                app.state::<vision::VisionState>().stop();
            }
        });
}
