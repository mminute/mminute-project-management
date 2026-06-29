use crate::domain::workspace_file::WorkspaceFile;
use serde::Serialize;
use std::fs;
use std::io;
use std::path::Path;

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReconciliationSummary {
    pub discovered_directories: Vec<String>,
    pub missing_project_directory_ids: Vec<String>,
    pub renamed_directory_candidates: Vec<RenamedDirectoryCandidate>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenamedDirectoryCandidate {
    pub project_id: String,
    pub old_directory_name: String,
    pub new_directory_name: String,
}

pub fn summarize_workspace_directories(
    workspace_path: &Path,
    workspace: &WorkspaceFile,
) -> io::Result<ReconciliationSummary> {
    let mut discovered = Vec::new();

    for entry in fs::read_dir(workspace_path)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }

        let Some(directory_name) = path
            .file_name()
            .and_then(|file_name| file_name.to_str())
            .map(|file_name| file_name.to_string())
        else {
            continue;
        };

        let is_project = workspace
            .projects
            .iter()
            .any(|project| project.directory_name == directory_name);
        let is_ignored = workspace
            .ignored_project_directories
            .iter()
            .any(|ignored| ignored.directory_name == directory_name);

        if !is_project && !is_ignored {
            discovered.push(directory_name);
        }
    }

    discovered.sort();

    let mut missing_project_directory_ids = workspace
        .projects
        .iter()
        .filter(|project| !workspace_path.join(&project.directory_name).is_dir())
        .map(|project| project.id.clone())
        .collect::<Vec<_>>();
    missing_project_directory_ids.sort();

    Ok(ReconciliationSummary {
        discovered_directories: discovered,
        missing_project_directory_ids,
        renamed_directory_candidates: Vec::new(),
    })
}
