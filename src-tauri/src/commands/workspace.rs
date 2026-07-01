use crate::domain::reconciliation::summarize_workspace_directories;
use crate::domain::reconciliation::RenamedDirectoryCandidate;
use crate::domain::sanitize::sanitize_directory_name;
use crate::domain::workspace_file::{
    new_id, timestamp, IgnoredProjectDirectory, Project, ProjectMarkerFile, WorkspaceFile,
    ARCHIVE_DIRECTORY_NAME, CURRENT_SCHEMA_VERSION, ICEBOX_DIRECTORY_NAME,
    PROJECT_MARKER_FILE_NAME, WORKSPACE_DATA_FILE_NAME,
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
    pub swimlane_id: Option<String>,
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

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveProjectLocationInput {
    pub project_id: String,
    pub workspace: WorkspaceFile,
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
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;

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
    let workspace_path = PathBuf::from(path);
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let data_path = workspace_path.join(WORKSPACE_DATA_FILE_NAME);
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
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let directory_path = workspace_path.join(&directory_name);
    if directory_path.exists() {
        return Err("A directory with that project name already exists.".to_string());
    }

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    let now = timestamp();
    let project_id = new_id("project");
    let swimlane_id = match input.swimlane_id.as_deref() {
        Some(submitted_swimlane_id) => workspace
            .swimlanes
            .iter()
            .find(|swimlane| swimlane.id == submitted_swimlane_id)
            .map(|swimlane| swimlane.id.clone())
            .ok_or_else(|| "Selected swimlane was not found.".to_string())?,
        None => workspace
            .swimlanes
            .iter()
            .find(|swimlane| swimlane.is_default)
            .or_else(|| workspace.swimlanes.first())
            .map(|swimlane| swimlane.id.clone())
            .ok_or_else(|| "Workspace must have at least one swimlane.".to_string())?,
    };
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
        swimlane_id,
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
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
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
    let directory_path = project_directory_path(&workspace_path, &workspace, &project);

    if input.delete_directory {
        if directory_path.exists() {
            fs::remove_dir_all(&directory_path).map_err(|error| error.to_string())?;
        }
    } else if directory_path.is_dir() {
        let already_ignored = workspace.ignored_project_directories.iter().any(|ignored| {
            ignored.directory_name == project_relative_directory_name(&workspace, &project)
        });

        if !already_ignored {
            let ignored_directory_name = project_relative_directory_name(&workspace, &project);
            workspace
                .ignored_project_directories
                .push(IgnoredProjectDirectory {
                    directory_name: ignored_directory_name,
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
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;

    let Some(project_index) = workspace
        .projects
        .iter_mut()
        .position(|project| project.id == input.project_id)
    else {
        return Err("Project not found.".to_string());
    };
    let project_snapshot = workspace.projects[project_index].clone();

    if project_snapshot.directory_name == sanitized_directory_name {
        return save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string());
    }

    let old_directory_name = project_snapshot.directory_name.clone();
    validate_direct_child_name(&old_directory_name)?;

    let old_directory_path = project_directory_path(&workspace_path, &workspace, &project_snapshot);
    let new_directory_path = old_directory_path
        .parent()
        .ok_or_else(|| "Unable to resolve project directory parent.".to_string())?
        .join(&sanitized_directory_name);

    if !old_directory_path.is_dir() {
        return Err("Current project directory does not exist.".to_string());
    }

    if new_directory_path.exists() {
        return Err("A directory with the requested name already exists.".to_string());
    }

    fs::rename(&old_directory_path, &new_directory_path).map_err(|error| error.to_string())?;

    let project = &mut workspace.projects[project_index];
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
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    let workspace_id = workspace.workspace_id.clone();

    let Some(project_index) = workspace
        .projects
        .iter()
        .position(|candidate| candidate.id == project_id)
    else {
        return Err("Project not found.".to_string());
    };
    let project_snapshot = workspace.projects[project_index].clone();

    validate_direct_child_name(&project_snapshot.directory_name)?;
    let directory_path = project_directory_path(&workspace_path, &workspace, &project_snapshot);
    if directory_path.exists() {
        return Err("Project directory already exists.".to_string());
    }

    fs::create_dir(&directory_path).map_err(|error| error.to_string())?;
    write_project_marker(
        &directory_path.join(PROJECT_MARKER_FILE_NAME),
        &workspace_id,
        &project_snapshot.id,
    )
    .map_err(|error| error.to_string())?;

    let project = &mut workspace.projects[project_index];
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
    let workspace_path = PathBuf::from(path);
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let resolved_directory = resolve_relative_project_directory(&new_directory_name)?;
    let directory_path = resolved_directory.to_path(&workspace_path);
    if !directory_path.is_dir() {
        return Err("Renamed directory does not exist.".to_string());
    }

    let marker = read_project_marker(&directory_path.join(PROJECT_MARKER_FILE_NAME))
        .ok_or_else(|| "Renamed directory does not contain a project marker.".to_string())?;

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    if marker.workspace_id != workspace.workspace_id || marker.project_id != project_id {
        return Err("Project marker does not match this workspace project.".to_string());
    }

    let Some(project_index) = workspace
        .projects
        .iter()
        .position(|candidate| candidate.id == project_id)
    else {
        return Err("Project not found.".to_string());
    };

    let next_location_id = if let Some(location_id) = system_location_id_for_directory(
        &workspace,
        resolved_directory.parent_directory_name.as_deref(),
    ) {
        Some(location_id)
    } else if system_directory_name_for_location(
        &workspace,
        &workspace.projects[project_index].location_id,
    )
    .is_some()
    {
        Some(
            workspace
                .columns
                .first()
                .map(|column| column.id.clone())
                .ok_or_else(|| "Workspace must have at least one column.".to_string())?,
        )
    } else {
        None
    };

    let project = &mut workspace.projects[project_index];
    project.directory_name = resolved_directory.directory_name;
    if let Some(location_id) = next_location_id {
        project.location_id = location_id;
    }
    project.updated_at = timestamp();
    workspace.updated_at = timestamp();

    save_and_summarize(workspace_path, workspace).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn import_directory(
    path: String,
    directory_name: String,
) -> Result<WorkspaceMutationResult, String> {
    let resolved_directory = resolve_relative_project_directory(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let directory_path = resolved_directory.to_path(&workspace_path);
    if !directory_path.is_dir() {
        return Err("Directory to import does not exist.".to_string());
    }

    let mut workspace = load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    if workspace
        .projects
        .iter()
        .any(|project| project.directory_name == resolved_directory.directory_name)
    {
        return Err("Directory is already tracked as a project.".to_string());
    }

    let marker_path = directory_path.join(PROJECT_MARKER_FILE_NAME);
    let project_id = read_project_marker(&marker_path)
        .filter(|marker| marker.workspace_id == workspace.workspace_id)
        .map(|marker| marker.project_id)
        .unwrap_or_else(|| new_id("project"));

    let now = timestamp();
    let location_id = system_location_id_for_directory(
        &workspace,
        resolved_directory.parent_directory_name.as_deref(),
    )
    .or_else(|| workspace.columns.first().map(|column| column.id.clone()))
    .ok_or_else(|| "Workspace must have at least one column.".to_string())?;
    let project = Project {
        id: project_id.clone(),
        title: resolved_directory.directory_name.clone(),
        description: String::new(),
        directory_name: resolved_directory.directory_name.clone(),
        location_id,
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
    let resolved_directory = resolve_relative_project_directory(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let directory_path = resolved_directory.to_path(&workspace_path);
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
    resolve_relative_project_directory(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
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
    let resolved_directory = resolve_relative_project_directory(&directory_name)?;

    let workspace_path = PathBuf::from(path);
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let directory_path = resolved_directory.to_path(&workspace_path);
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

#[tauri::command]
pub fn move_project_location(
    path: String,
    input: MoveProjectLocationInput,
) -> Result<WorkspaceMutationResult, String> {
    let workspace_path = PathBuf::from(path);
    ensure_system_location_directories(&workspace_path).map_err(|error| error.to_string())?;
    let current_workspace =
        load_workspace_file(&workspace_path).map_err(|error| error.to_string())?;
    let mut next_workspace = input.workspace;
    next_workspace.normalize();

    let Some(current_project) = current_workspace
        .projects
        .iter()
        .find(|project| project.id == input.project_id)
    else {
        return Err("Project not found.".to_string());
    };

    let Some(next_project) = next_workspace
        .projects
        .iter()
        .find(|project| project.id == input.project_id)
    else {
        return Err("Project not found in updated workspace.".to_string());
    };

    validate_direct_child_name(&next_project.directory_name)?;
    if !workspace_has_location(&next_workspace, &next_project.location_id) {
        return Err("Project location does not exist.".to_string());
    }

    let current_directory_path =
        project_directory_path(&workspace_path, &current_workspace, current_project);
    let next_directory_path =
        project_directory_path(&workspace_path, &next_workspace, next_project);

    if current_directory_path != next_directory_path {
        if !current_directory_path.is_dir() {
            return Err("Current project directory does not exist.".to_string());
        }

        if next_directory_path.exists() {
            return Err(
                "A directory with that project name already exists in the destination. Rename the project folder before moving it."
                    .to_string(),
            );
        }

        if let Some(parent) = next_directory_path.parent() {
            fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        fs::rename(&current_directory_path, &next_directory_path)
            .map_err(|error| error.to_string())?;
    }

    next_workspace.updated_at = timestamp();
    save_and_summarize(workspace_path, next_workspace).map_err(|error| error.to_string())
}

#[derive(Debug)]
struct ResolvedProjectDirectory {
    parent_directory_name: Option<String>,
    directory_name: String,
}

impl ResolvedProjectDirectory {
    fn to_path(&self, workspace_path: &Path) -> PathBuf {
        match &self.parent_directory_name {
            Some(parent_directory_name) => workspace_path
                .join(parent_directory_name)
                .join(&self.directory_name),
            None => workspace_path.join(&self.directory_name),
        }
    }
}

fn ensure_system_location_directories(workspace_path: &Path) -> io::Result<()> {
    fs::create_dir_all(workspace_path.join(ARCHIVE_DIRECTORY_NAME))?;
    fs::create_dir_all(workspace_path.join(ICEBOX_DIRECTORY_NAME))
}

fn resolve_relative_project_directory(
    relative_directory_name: &str,
) -> Result<ResolvedProjectDirectory, String> {
    let parts = relative_directory_name.split('/').collect::<Vec<_>>();
    match parts.as_slice() {
        [directory_name] => {
            validate_direct_child_name(directory_name)?;
            if is_system_directory_name(directory_name) {
                return Err("System directories cannot be imported as projects.".to_string());
            }

            Ok(ResolvedProjectDirectory {
                parent_directory_name: None,
                directory_name: (*directory_name).to_string(),
            })
        }
        [parent_directory_name, directory_name]
            if is_system_directory_name(parent_directory_name) =>
        {
            validate_direct_child_name(directory_name)?;
            Ok(ResolvedProjectDirectory {
                parent_directory_name: Some((*parent_directory_name).to_string()),
                directory_name: (*directory_name).to_string(),
            })
        }
        _ => Err("Directory name must be a workspace project directory.".to_string()),
    }
}

fn project_directory_path(
    workspace_path: &Path,
    workspace: &WorkspaceFile,
    project: &Project,
) -> PathBuf {
    match system_directory_name_for_location(workspace, &project.location_id) {
        Some(system_directory_name) => workspace_path
            .join(system_directory_name)
            .join(&project.directory_name),
        None => workspace_path.join(&project.directory_name),
    }
}

fn project_relative_directory_name(workspace: &WorkspaceFile, project: &Project) -> String {
    match system_directory_name_for_location(workspace, &project.location_id) {
        Some(system_directory_name) => {
            format!("{system_directory_name}/{}", project.directory_name)
        }
        None => project.directory_name.clone(),
    }
}

fn system_directory_name_for_location<'a>(
    workspace: &'a WorkspaceFile,
    location_id: &str,
) -> Option<&'a str> {
    workspace
        .system_locations
        .iter()
        .find(|location| location.id == location_id)
        .and_then(|location| match location.role.as_str() {
            "archive" => Some(ARCHIVE_DIRECTORY_NAME),
            "icebox" => Some(ICEBOX_DIRECTORY_NAME),
            _ => None,
        })
}

fn system_location_id_for_directory(
    workspace: &WorkspaceFile,
    parent_directory_name: Option<&str>,
) -> Option<String> {
    let role = match parent_directory_name {
        Some(ARCHIVE_DIRECTORY_NAME) => "archive",
        Some(ICEBOX_DIRECTORY_NAME) => "icebox",
        _ => return None,
    };

    workspace
        .system_locations
        .iter()
        .find(|location| location.role == role)
        .map(|location| location.id.clone())
}

fn workspace_has_location(workspace: &WorkspaceFile, location_id: &str) -> bool {
    workspace
        .columns
        .iter()
        .any(|column| column.id == location_id)
        || workspace
            .system_locations
            .iter()
            .any(|location| location.id == location_id)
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

fn is_system_directory_name(directory_name: &str) -> bool {
    directory_name == ARCHIVE_DIRECTORY_NAME || directory_name == ICEBOX_DIRECTORY_NAME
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
