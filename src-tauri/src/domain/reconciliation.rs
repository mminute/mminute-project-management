use crate::domain::workspace_file::{ProjectMarkerFile, WorkspaceFile, PROJECT_MARKER_FILE_NAME};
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

#[derive(Clone, Debug, Serialize)]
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
    let mut renamed_directory_candidates = Vec::new();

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

        let matching_project = workspace
            .projects
            .iter()
            .find(|project| project.directory_name == directory_name);
        let is_ignored = workspace
            .ignored_project_directories
            .iter()
            .any(|ignored| ignored.directory_name == directory_name);

        if matching_project.is_none() && !is_ignored {
            if let Some(marker) = read_project_marker(&path.join(PROJECT_MARKER_FILE_NAME)) {
                if marker.workspace_id == workspace.workspace_id {
                    if let Some(project) = workspace
                        .projects
                        .iter()
                        .find(|project| project.id == marker.project_id)
                    {
                        if project.directory_name != directory_name {
                            renamed_directory_candidates.push(RenamedDirectoryCandidate {
                                project_id: project.id.clone(),
                                old_directory_name: project.directory_name.clone(),
                                new_directory_name: directory_name,
                            });
                            continue;
                        }
                    }
                }
            }

            discovered.push(directory_name);
        }
    }

    discovered.sort();
    renamed_directory_candidates.sort_by(|left, right| {
        left.project_id
            .cmp(&right.project_id)
            .then(left.new_directory_name.cmp(&right.new_directory_name))
    });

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
        renamed_directory_candidates,
    })
}

fn read_project_marker(marker_path: &Path) -> Option<ProjectMarkerFile> {
    let contents = fs::read_to_string(marker_path).ok()?;
    serde_json::from_str(&contents).ok()
}
