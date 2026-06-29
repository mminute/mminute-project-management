use serde::Serialize;
use tauri::{
    menu::{Menu, MenuItem, SubmenuBuilder, HELP_SUBMENU_ID},
    AppHandle, Emitter, Runtime,
};

const FILE_OPEN_WORKSPACE_MENU_ID: &str = "file.openWorkspace";
const HELP_KEYBOARD_NAVIGATION_MENU_ID: &str = "help.keyboardNavigation";
const APP_MENU_EVENT: &str = "app-menu";

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AppMenuPayload {
    id: String,
}

pub fn build_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let menu = Menu::default(app)?;
    let open_workspace_item = MenuItem::with_id(
        app,
        FILE_OPEN_WORKSPACE_MENU_ID,
        "Open Workspace...",
        true,
        Some("CmdOrCtrl+O"),
    )?;

    if let Some(file_menu) = menu.items()?.into_iter().find_map(|item| {
        let submenu = item.as_submenu()?.clone();
        let text = submenu.text().ok()?;
        (text == "File").then_some(submenu)
    }) {
        file_menu.prepend(&open_workspace_item)?;
    } else {
        let file_menu = SubmenuBuilder::new(app, "File")
            .item(&open_workspace_item)
            .build()?;
        menu.insert(&file_menu, 0)?;
    }

    let keyboard_navigation_item = MenuItem::with_id(
        app,
        HELP_KEYBOARD_NAVIGATION_MENU_ID,
        "Keyboard Navigation",
        true,
        None::<&str>,
    )?;

    if let Some(help_menu) = menu
        .get(HELP_SUBMENU_ID)
        .and_then(|item| item.as_submenu().cloned())
    {
        help_menu.prepend(&keyboard_navigation_item)?;
    } else {
        let help_menu = SubmenuBuilder::with_id(app, HELP_SUBMENU_ID, "Help")
            .item(&keyboard_navigation_item)
            .build()?;
        menu.append(&help_menu)?;
    }

    Ok(menu)
}

pub fn handle_menu_event<R: Runtime>(app: &AppHandle<R>, event_id: &str) {
    if event_id == FILE_OPEN_WORKSPACE_MENU_ID || event_id == HELP_KEYBOARD_NAVIGATION_MENU_ID {
        let _ = app.emit(
            APP_MENU_EVENT,
            AppMenuPayload {
                id: event_id.to_string(),
            },
        );
    }
}
