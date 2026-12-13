/// Ponto de entrada do app. Plugins (dialog, fs, sql) serão registrados aqui
/// à medida que cada tarefa precisar deles.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("falha ao iniciar o Planta Studio");
}
