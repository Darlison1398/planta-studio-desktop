/// Comandos do app. Declará-los aqui faz o Tauri exigir permissão explícita para cada um
/// (capabilities/default.json): a janela só chama o que estiver lá.
const COMMANDS: &[&str] = &[
    "list_projects",
    "create_project",
    "open_project",
    "rename_project",
    "duplicate_project",
    "delete_project",
    "save_document",
    "list_revisions",
    "load_revision",
    "list_assets",
    "import_asset",
    "read_asset",
    "export_image",
    "vision_status",
    "vision_start",
    "vision_stop",
    "vision_detect_walls",
    "vision_remove_objects",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("falha no build do Tauri");
}
