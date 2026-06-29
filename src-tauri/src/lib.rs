mod commands;
mod domain;
mod fs;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            commands::workspace::create_project,
            commands::workspace::delete_ignored_directory,
            commands::workspace::delete_project,
            commands::workspace::get_recent_workspaces,
            commands::workspace::ignore_directory,
            commands::workspace::import_directory,
            commands::workspace::open_workspace,
            commands::workspace::rename_project_directory,
            commands::workspace::save_workspace,
            commands::workspace::unignore_directory,
            commands::workspace::workspace_data_file_name
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
