use crate::domain::reconciliation::{
    summarize_workspace_directories, ReconciliationSummary, RenamedDirectoryCandidate,
};
use crate::domain::workspace_file::{
    WorkspaceFile, ARCHIVE_DIRECTORY_NAME, ICEBOX_DIRECTORY_NAME, WORKSPACE_DATA_FILE_NAME,
};
use notify::{Config, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, State};

const WORKSPACE_RECONCILIATION_EVENT: &str = "workspace-reconciliation";

#[derive(Default)]
pub struct WorkspaceWatcherState {
    active_watcher: Mutex<Option<ActiveWorkspaceWatcher>>,
}

struct ActiveWorkspaceWatcher {
    _watcher: RecommendedWatcher,
    stop_tx: Sender<()>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WorkspaceReconciliationPayload {
    workspace_path: String,
    discovered_directories: Vec<String>,
    missing_project_directory_ids: Vec<String>,
    renamed_directory_candidates: Vec<RenamedDirectoryCandidate>,
}

#[tauri::command]
pub fn start_workspace_watcher(
    app: AppHandle,
    state: State<'_, WorkspaceWatcherState>,
    path: String,
) -> Result<(), String> {
    let workspace_path = PathBuf::from(path);
    if !workspace_path.is_dir() {
        return Err("Workspace path must be a directory.".to_string());
    }

    stop_active_watcher(&state)?;

    let (event_tx, event_rx) = mpsc::channel();
    let (stop_tx, stop_rx) = mpsc::channel();
    let mut watcher = RecommendedWatcher::new(
        move |result| {
            let _ = event_tx.send(result);
        },
        Config::default(),
    )
    .map_err(|error| error.to_string())?;

    watcher
        .watch(&workspace_path, RecursiveMode::NonRecursive)
        .map_err(|error| error.to_string())?;
    for system_directory_name in [ARCHIVE_DIRECTORY_NAME, ICEBOX_DIRECTORY_NAME] {
        let system_path = workspace_path.join(system_directory_name);
        if system_path.is_dir() {
            watcher
                .watch(&system_path, RecursiveMode::NonRecursive)
                .map_err(|error| error.to_string())?;
        }
    }

    let app_for_thread = app.clone();
    let watched_path = workspace_path.clone();
    thread::spawn(move || loop {
        if stop_rx.try_recv().is_ok() {
            break;
        }

        match event_rx.recv_timeout(Duration::from_millis(250)) {
            Ok(_) => {
                while event_rx.recv_timeout(Duration::from_millis(500)).is_ok() {
                    if stop_rx.try_recv().is_ok() {
                        return;
                    }
                }
                emit_reconciliation_summary(&app_for_thread, &watched_path);
            }
            Err(RecvTimeoutError::Timeout) => continue,
            Err(RecvTimeoutError::Disconnected) => break,
        }
    });

    let mut active_watcher = state
        .active_watcher
        .lock()
        .map_err(|_| "Unable to lock workspace watcher state.".to_string())?;
    active_watcher.replace(ActiveWorkspaceWatcher {
        _watcher: watcher,
        stop_tx,
    });

    Ok(())
}

#[tauri::command]
pub fn stop_workspace_watcher(state: State<'_, WorkspaceWatcherState>) -> Result<(), String> {
    stop_active_watcher(&state)
}

fn stop_active_watcher(state: &State<'_, WorkspaceWatcherState>) -> Result<(), String> {
    let mut active_watcher = state
        .active_watcher
        .lock()
        .map_err(|_| "Unable to lock workspace watcher state.".to_string())?;

    if let Some(active_watcher) = active_watcher.take() {
        let _ = active_watcher.stop_tx.send(());
    }

    Ok(())
}

fn emit_reconciliation_summary(app: &AppHandle, workspace_path: &Path) {
    let Ok(workspace) = load_workspace_file(workspace_path) else {
        return;
    };
    let Ok(summary) = summarize_workspace_directories(workspace_path, &workspace) else {
        return;
    };

    let _ = app.emit(
        WORKSPACE_RECONCILIATION_EVENT,
        reconciliation_payload(workspace_path, summary),
    );
}

fn reconciliation_payload(
    workspace_path: &Path,
    summary: ReconciliationSummary,
) -> WorkspaceReconciliationPayload {
    WorkspaceReconciliationPayload {
        workspace_path: workspace_path.to_string_lossy().to_string(),
        discovered_directories: summary.discovered_directories,
        missing_project_directory_ids: summary.missing_project_directory_ids,
        renamed_directory_candidates: summary.renamed_directory_candidates,
    }
}

fn load_workspace_file(workspace_path: &Path) -> Result<WorkspaceFile, String> {
    let data_path = workspace_path.join(WORKSPACE_DATA_FILE_NAME);
    let contents = fs::read_to_string(data_path).map_err(|error| error.to_string())?;
    let mut workspace =
        serde_json::from_str::<WorkspaceFile>(&contents).map_err(|error| error.to_string())?;
    workspace.normalize();
    Ok(workspace)
}
