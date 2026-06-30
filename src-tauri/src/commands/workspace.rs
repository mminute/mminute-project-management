use crate::domain::reconciliation::summarize_workspace_directories;
use crate::domain::reconciliation::RenamedDirectoryCandidate;
use crate::domain::sanitize::sanitize_directory_name;
use crate::domain::workspace_file::{
    new_id, timestamp, IgnoredProjectDirectory, Project, ProjectMarkerFile, WorkspaceFile,
    CURRENT_SCHEMA_VERSION, PROJECT_MARKER_FILE_NAME, WORKSPACE_DATA_FILE_NAME,
};
use crate::fs::atomic_write::write_string_atomically;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[tauri::command]
pub fn workspace_data_file_name() -> &'static str {
    WORKSPACE_DATA_FILE_NAME
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentWorkspace {
    pub path: String,
    pub label: String,
    pub last_opened_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenWorkspaceResult {
    pub workspace_path: String,
    pub workspace: WorkspaceFile,
    pub discovered_directories: Vec<String>,
    pub missing_project_directory_ids: Vec<String>,
    pub renamed_directory_candidates: Vec<RenamedDirectoryCandidate>,
    pub created: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceMutationResult {
    pub workspace: WorkspaceFile,
    pub discovered_directories: Vec<String>,
    pub missing_project_directory_ids: Vec<String>,
    pub renamed_directory_candidates: Vec<RenamedDirectoryCandidate>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectInput {
    pub title: String,
    pub description: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub due_date: Option<String>,
    pub priority: Option<String>,
    pub tags: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteProjectInput {
    pub project_id: String,
    pub delete_directory: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameProjectDirectoryInput {
    pub project_id: String,
    pub new_directory_name: String,
}

#[tauri::command]
pub fn get_recent_workspaces(app: AppHandle) -> Result<Vec<RecentWorkspace>, String> {
    read_recent_workspaces(&app).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_workspace(app: AppHandle, path: String) -> Result<OpenWorkspaceResult, String> {
    let workspace_path = PathBuf::from(path);
    if !workspace_path.is_dir() {
        return Err("Workspace path must be a directory.".to_string());
    }

    let data_path = workspace_path.join(WORKSPACE_DATA_FILE_NAME);
    let created = !data_path.exists();

    let workspace = if created {
        let workspace_name = workspace_path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("Workspace")
            .to_string();
        let workspace = WorkspaceFile::new(workspace_name);
        save_workspace_file(&data_path, &workspace).map_err(|error| error.to_string())?;
        workspace
    } else {
        let contents = fs::read_to_string(&data_path).map_err(|error| error.to_string())?;
        let mut workspace =
            serde_json::from_str::<WorkspaceFile>(&contents).map_err(|error| error.to_string())?;
        workspace.normalize();
        workspace
    };

    let reconciliation_summary = summarize_workspace_directories(&workspace_path, &workspace)
        .map_err(|error| error.to_string())?;

    remember_workspace(&app, &workspace_path).map_err(|error| error.to_string())?;

    Ok(OpenWorkspaceResult {
        workspace_path: workspace_path.to_string_lossy().to_string(),
        workspace,
        discovered_directories: reconciliation_summary.discovered_directories,
        missing_project_directory_ids: reconciliation_summary.missing_project_directory_ids,
        renamed_directory_candidates: reconciliation_summary.renamed_directory_candidates,
        created,
    })
}

#[tauri::command]
pub fn save_workspace(path: String, workspace: WorkspaceFile) -> Result<(), String> {
    let data_path = PathBuf::from(path).join(WORKSPACE_DATA_FILE_NAME);
    save_workspace_file(&data_path, &workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn create_project(
    path: String,
    input: CreateProjectInput,
) -> Result<WorkspaceMutationResult, String> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err("Project title is required.".to_string());
    }

    let directory_name = sanitize_directory_name(title);
    validate_direct_child_name(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    let directory_path = workspace_path.join(&directory_name);
    if directory_path.exists() {
        return Err("A directory with that project name already exists.".to_string());
    }

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    let now = timestamp();
    let project_id = new_id("project");
    let project = Project {
        id: project_id.clone(),
        title: title.to_string(),
        description: input.description,
        directory_name,
        location_id: workspace
            .columns
            .first()
            .map(|column| column.id.clone())
            .ok_or_else(|| "Workspace must have at least one column.".to_string())?,
        swimlane_id: workspace
            .swimlanes
            .iter()
            .find(|swimlane| swimlane.is_default)
            .or_else(|| workspace.swimlanes.first())
            .map(|swimlane| swimlane.id.clone())
            .ok_or_else(|| "Workspace must have at least one swimlane.".to_string())?,
        order: next_project_order(&workspace),
        priority: input.priority,
        start_date: input.start_date,
        end_date: input.end_date,
        due_date: input.due_date,
        tags: input.tags,
        checklist: Vec::new(),
        blocker_project_ids: Vec::new(),
        created_at: now.clone(),
        updated_at: now,
    };

    fs::create_dir(&directory_path).map_err(|error| error.to_string())?;
    write_project_marker(
        &directory_path.join(PROJECT_MARKER_FILE_NAME),
        &workspace.workspace_id,
        &project_id,
    )
    .map_err(|error| error.to_string())?;

    workspace.projects.push(project);
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_project(
    path: String,
    input: DeleteProjectInput,
) -> Result<WorkspaceMutationResult, String> {
    let workspace_path = PathBuf::from(path);
    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;

    let Some(project_index) = workspace
        .projects
        .iter()
        .position(|project| project.id == input.project_id)
    else {
        return Err("Project not found.".to_string());
    };

    let project = workspace.projects.remove(project_index);
    validate_direct_child_name(&project.directory_name)?;
    let directory_path = workspace_path.join(&project.directory_name);

    if input.delete_directory {
        if directory_path.exists() {
            fs::remove_dir_all(&directory_path).map_err(|error| error.to_string())?;
        }
    } else if directory_path.is_dir() {
        let already_ignored = workspace
            .ignored_project_directories
            .iter()
            .any(|ignored| ignored.directory_name == project.directory_name);

        if !already_ignored {
            workspace
                .ignored_project_directories
                .push(IgnoredProjectDirectory {
                    directory_name: project.directory_name,
                    marker_project_id: Some(project.id),
                    ignored_at: timestamp(),
                });
        }
    }

    for remaining_project in &mut workspace.projects {
        remaining_project
            .blocker_project_ids
            .retain(|blocker_id| blocker_id != &input.project_id);
    }

    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn rename_project_directory(
    path: String,
    input: RenameProjectDirectoryInput,
) -> Result<WorkspaceMutationResult, String> {
    let sanitized_directory_name = sanitize_directory_name(&input.new_directory_name);
    validate_direct_child_name(&sanitized_directory_name)?;

    let workspace_path = PathBuf::from(path);
    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;

    let Some(project) = workspace
        .projects
        .iter_mut()
        .find(|project| project.id == input.project_id)
    else {
        return Err("Project not found.".to_string());
    };

    if project.directory_name == sanitized_directory_name {
        return save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string());
    }

    let old_directory_name = project.directory_name.clone();
    validate_direct_child_name(&old_directory_name)?;

    let old_directory_path = workspace_path.join(&old_directory_name);
    let new_directory_path = workspace_path.join(&sanitized_directory_name);

    if !old_directory_path.is_dir() {
        return Err("Current project directory does not exist.".to_string());
    }

    if new_directory_path.exists() {
        return Err("A directory with the requested name already exists.".to_string());
    }

    fs::rename(&old_directory_path, &new_directory_path).map_err(|error| error.to_string())?;

    project.directory_name = sanitized_directory_name;
    project.updated_at = timestamp();
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn recreate_project_directory(
    path: String,
    project_id: String,
) -> Result<WorkspaceMutationResult, String> {
    let workspace_path = PathBuf::from(path);
    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    let workspace_id = workspace.workspace_id.clone();

    let Some(project) = workspace
        .projects
        .iter_mut()
        .find(|candidate| candidate.id == project_id)
    else {
        return Err("Project not found.".to_string());
    };

    validate_direct_child_name(&project.directory_name)?;
    let directory_path = workspace_path.join(&project.directory_name);
    if directory_path.exists() {
        return Err("Project directory already exists.".to_string());
    }

    fs::create_dir(&directory_path).map_err(|error| error.to_string())?;
    write_project_marker(
        &directory_path.join(PROJECT_MARKER_FILE_NAME),
        &workspace_id,
        &project.id,
    )
    .map_err(|error| error.to_string())?;

    project.updated_at = timestamp();
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn accept_project_directory_rename(
    path: String,
    project_id: String,
    new_directory_name: String,
) -> Result<WorkspaceMutationResult, String> {
    validate_direct_child_name(&new_directory_name)?;

    let workspace_path = PathBuf::from(path);
    let directory_path = workspace_path.join(&new_directory_name);
    if !directory_path.is_dir() {
        return Err("Renamed directory does not exist.".to_string());
    }

    let marker = read_project_marker(&directory_path.join(PROJECT_MARKER_FILE_NAME))
        .ok_or_else(|| "Renamed directory does not contain a project marker.".to_string())?;

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    if marker.workspace_id != workspace.workspace_id || marker.project_id != project_id {
        return Err("Project marker does not match this workspace project.".to_string());
    }

    let Some(project) = workspace
        .projects
        .iter_mut()
        .find(|candidate| candidate.id == project_id)
    else {
        return Err("Project not found.".to_string());
    };

    project.directory_name = new_directory_name;
    project.updated_at = timestamp();
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn import_directory(
    path: String,
    directory_name: String,
) -> Result<WorkspaceMutationResult, String> {
    validate_direct_child_name(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    let directory_path = workspace_path.join(&directory_name);
    if !directory_path.is_dir() {
        return Err("Directory to import does not exist.".to_string());
    }

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    if workspace
        .projects
        .iter()
        .any(|project| project.directory_name == directory_name)
    {
        return Err("Directory is already tracked as a project.".to_string());
    }

    let marker_path = directory_path.join(PROJECT_MARKER_FILE_NAME);
    let project_id = read_project_marker(&marker_path)
        .filter(|marker| marker.workspace_id == workspace.workspace_id)
        .map(|marker| marker.project_id)
        .unwrap_or_else(|| new_id("project"));

    let now = timestamp();
    let project = Project {
        id: project_id.clone(),
        title: directory_name.clone(),
        description: String::new(),
        directory_name: directory_name.clone(),
        location_id: workspace
            .columns
            .first()
            .map(|column| column.id.clone())
            .ok_or_else(|| "Workspace must have at least one column.".to_string())?,
        swimlane_id: workspace
            .swimlanes
            .iter()
            .find(|swimlane| swimlane.is_default)
            .or_else(|| workspace.swimlanes.first())
            .map(|swimlane| swimlane.id.clone())
            .ok_or_else(|| "Workspace must have at least one swimlane.".to_string())?,
        order: next_project_order(&workspace),
        priority: None,
        start_date: None,
        end_date: None,
        due_date: None,
        tags: Vec::new(),
        checklist: Vec::new(),
        blocker_project_ids: Vec::new(),
        created_at: now.clone(),
        updated_at: now,
    };

    write_project_marker(&marker_path, &workspace.workspace_id, &project_id)
        .map_err(|error| error.to_string())?;

    workspace
        .ignored_project_directories
        .retain(|ignored| ignored.directory_name != directory_name);
    workspace.projects.push(project);
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn ignore_directory(
    path: String,
    directory_name: String,
) -> Result<WorkspaceMutationResult, String> {
    validate_direct_child_name(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    let directory_path = workspace_path.join(&directory_name);
    if !directory_path.is_dir() {
        return Err("Directory to ignore does not exist.".to_string());
    }

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    if workspace
        .ignored_project_directories
        .iter()
        .any(|ignored| ignored.directory_name == directory_name)
    {
        return save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string());
    }

    let marker_project_id = read_project_marker(&directory_path.join(PROJECT_MARKER_FILE_NAME))
        .map(|marker| marker.project_id);

    workspace
        .ignored_project_directories
        .push(IgnoredProjectDirectory {
            directory_name,
            marker_project_id,
            ignored_at: timestamp(),
        });
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn unignore_directory(
    path: String,
    directory_name: String,
) -> Result<WorkspaceMutationResult, String> {
    validate_direct_child_name(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    workspace
        .ignored_project_directories
        .retain(|ignored| ignored.directory_name != directory_name);
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn delete_ignored_directory(
    path: String,
    directory_name: String,
) -> Result<WorkspaceMutationResult, String> {
    validate_direct_child_name(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    let directory_path = workspace_path.join(&directory_name);
    if !directory_path.is_dir() {
        return Err("Ignored directory does not exist.".to_string());
    }

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    let is_ignored = workspace
        .ignored_project_directories
        .iter()
        .any(|ignored| ignored.directory_name == directory_name);

    if !is_ignored {
        return Err("Directory is not ignored.".to_string());
    }

    fs::remove_dir_all(&directory_path).map_err(|error| error.to_string())?;
    workspace
        .ignored_project_directories
        .retain(|ignored| ignored.directory_name != directory_name);
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

fn save_and_summarize(
    workspace_path: PathBuf,
    workspace: WorkspaceFile,
) -> io::Result<WorkspaceMutationResult> {
    save_workspace_file(&workspace_path.join(WORKSPACE_DATA_FILE_NAME), &workspace)?;
    let reconciliation_summary = summarize_workspace_directories(&workspace_path, &workspace)?;

    Ok(WorkspaceMutationResult {
        workspace,
        discovered_directories: reconciliation_summary.discovered_directories,
        missing_project_directory_ids: reconciliation_summary.missing_project_directory_ids,
        renamed_directory_candidates: reconciliation_summary.renamed_directory_candidates,
    })
}

fn load_workspace_file(workspace_path: &Path) -> io::Result<WorkspaceFile> {
    let data_path = workspace_path.join(WORKSPACE_DATA_FILE_NAME);
    let contents = fs::read_to_string(data_path)?;
    let mut workspace =
        serde_json::from_str::<WorkspaceFile>(&contents).map_err(io::Error::other)?;
    workspace.normalize();
    Ok(workspace)
}

fn save_workspace_file(path: &Path, workspace: &WorkspaceFile) -> io::Result<()> {
    let contents = serde_json::to_string_pretty(workspace)?;
    write_string_atomically(path, &contents)
}

fn read_project_marker(marker_path: &Path) -> Option<ProjectMarkerFile> {
    let contents = fs::read_to_string(marker_path).ok()?;
    serde_json::from_str(&contents).ok()
}

fn write_project_marker(
    marker_path: &Path,
    workspace_id: &str,
    project_id: &str,
) -> io::Result<()> {
    let marker = ProjectMarkerFile {
        schema_version: CURRENT_SCHEMA_VERSION,
        project_id: project_id.to_string(),
        workspace_id: workspace_id.to_string(),
    };
    let contents = serde_json::to_string_pretty(&marker)?;
    write_string_atomically(marker_path, &contents)
}

fn next_project_order(workspace: &WorkspaceFile) -> f64 {
    workspace
        .projects
        .iter()
        .map(|project| project.order)
        .fold(0.0, f64::max)
        + 1.0
}

fn validate_direct_child_name(directory_name: &str) -> Result<(), String> {
    if directory_name.is_empty()
        || directory_name.contains('/')
        || directory_name.contains('\\')
        || directory_name == "."
        || directory_name == ".."
    {
        return Err("Directory name must be a direct child of the workspace.".to_string());
    }

    Ok(())
}

fn remember_workspace(app: &AppHandle, workspace_path: &Path) -> io::Result<()> {
    let mut recent_workspaces = read_recent_workspaces(app)?;
    let path = workspace_path.to_string_lossy().to_string();
    let label = workspace_path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or(&path)
        .to_string();

    recent_workspaces.retain(|workspace| workspace.path != path);
    recent_workspaces.insert(
        0,
        RecentWorkspace {
            path,
            label,
            last_opened_at: crate::domain::workspace_file::timestamp(),
        },
    );
    recent_workspaces.truncate(5);

    let recent_path = recent_workspaces_path(app)?;
    if let Some(parent) = recent_path.parent() {
        fs::create_dir_all(parent)?;
    }
    let contents = serde_json::to_string_pretty(&recent_workspaces)?;
    write_string_atomically(&recent_path, &contents)
}

fn read_recent_workspaces(app: &AppHandle) -> io::Result<Vec<RecentWorkspace>> {
    let recent_path = recent_workspaces_path(app)?;
    if !recent_path.exists() {
        return Ok(Vec::new());
    }

    let contents = fs::read_to_string(recent_path)?;
    serde_json::from_str(&contents).map_err(io::Error::other)
}

fn recent_workspaces_path(app: &AppHandle) -> io::Result<PathBuf> {
    app.path()
        .app_config_dir()
        .map(|path| path.join("recent-workspaces.json"))
        .map_err(io::Error::other)
}
