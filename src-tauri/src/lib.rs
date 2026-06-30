mod app_menu;
mod commands;
mod domain;
mod fs;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(fs::watcher::WorkspaceWatcherState::default())
        .setup(|app| {
            let menu = app_menu::build_menu(app.handle())?;
            app.set_menu(menu)?;
            Ok(())
        })
        .on_menu_event(|app, event| {
            app_menu::handle_menu_event(app, event.id().as_ref());
        })
        .invoke_handler(tauri::generate_handler![
            commands::workspace::accept_project_directory_rename,
            commands::workspace::create_project,
            commands::workspace::delete_ignored_directory,
            commands::workspace::delete_project,
            commands::workspace::get_recent_workspaces,
            commands::workspace::ignore_directory,
            commands::workspace::import_directory,
            commands::workspace::move_project_location,
            commands::workspace::open_workspace,
            commands::workspace::recreate_project_directory,
            commands::workspace::rename_project_directory,
            commands::workspace::save_workspace,
            fs::watcher::start_workspace_watcher,
            fs::watcher::stop_workspace_watcher,
            commands::workspace::unignore_directory,
            commands::workspace::workspace_data_file_name
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
