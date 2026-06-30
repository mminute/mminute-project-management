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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::workspace_file::{
        ChecklistItem, ColumnLocation, IgnoredProjectDirectory, Project, Swimlane, SystemLocation,
        CURRENT_SCHEMA_VERSION,
    };
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn detects_unknown_direct_child_directories() {
        let test_root = TestWorkspaceRoot::new("unknown-directories");
        let workspace = workspace_with_projects(Vec::new(), Vec::new());
        fs::create_dir(test_root.path().join("ExternalProject")).unwrap();

        let summary = summarize_workspace_directories(test_root.path(), &workspace).unwrap();

        assert_eq!(summary.discovered_directories, vec!["ExternalProject"]);
        assert!(summary.missing_project_directory_ids.is_empty());
        assert!(summary.renamed_directory_candidates.is_empty());
    }

    #[test]
    fn suppresses_known_and_ignored_directories() {
        let test_root = TestWorkspaceRoot::new("known-and-ignored");
        let project = project("project_a", "KnownProject");
        let ignored_directory = IgnoredProjectDirectory {
            directory_name: "IgnoredProject".to_string(),
            marker_project_id: None,
            ignored_at: "now".to_string(),
        };
        let workspace = workspace_with_projects(vec![project], vec![ignored_directory]);
        fs::create_dir(test_root.path().join("KnownProject")).unwrap();
        fs::create_dir(test_root.path().join("IgnoredProject")).unwrap();

        let summary = summarize_workspace_directories(test_root.path(), &workspace).unwrap();

        assert!(summary.discovered_directories.is_empty());
        assert!(summary.missing_project_directory_ids.is_empty());
        assert!(summary.renamed_directory_candidates.is_empty());
    }

    #[test]
    fn reports_missing_project_directories() {
        let test_root = TestWorkspaceRoot::new("missing-projects");
        let workspace =
            workspace_with_projects(vec![project("project_a", "MissingProject")], Vec::new());

        let summary = summarize_workspace_directories(test_root.path(), &workspace).unwrap();

        assert_eq!(summary.missing_project_directory_ids, vec!["project_a"]);
        assert!(summary.discovered_directories.is_empty());
        assert!(summary.renamed_directory_candidates.is_empty());
    }

    #[test]
    fn detects_marker_based_rename_candidates() {
        let test_root = TestWorkspaceRoot::new("renamed-projects");
        let workspace = workspace_with_projects(vec![project("project_a", "OldName")], Vec::new());
        let renamed_path = test_root.path().join("NewName");
        fs::create_dir(&renamed_path).unwrap();
        write_marker(&renamed_path, &workspace.workspace_id, "project_a");

        let summary = summarize_workspace_directories(test_root.path(), &workspace).unwrap();

        assert!(summary.discovered_directories.is_empty());
        assert_eq!(summary.missing_project_directory_ids, vec!["project_a"]);
        assert_eq!(summary.renamed_directory_candidates.len(), 1);
        assert_eq!(
            summary.renamed_directory_candidates[0].project_id,
            "project_a"
        );
        assert_eq!(
            summary.renamed_directory_candidates[0].old_directory_name,
            "OldName",
        );
        assert_eq!(
            summary.renamed_directory_candidates[0].new_directory_name,
            "NewName",
        );
    }

    fn workspace_with_projects(
        projects: Vec<Project>,
        ignored_project_directories: Vec<IgnoredProjectDirectory>,
    ) -> WorkspaceFile {
        WorkspaceFile {
            schema_version: CURRENT_SCHEMA_VERSION,
            workspace_id: "workspace_a".to_string(),
            workspace_name: "Test Workspace".to_string(),
            columns: vec![ColumnLocation {
                id: "column_a".to_string(),
                label: "Backlog".to_string(),
            }],
            system_locations: vec![
                SystemLocation {
                    id: "icebox".to_string(),
                    role: "icebox".to_string(),
                    label: "Icebox".to_string(),
                },
                SystemLocation {
                    id: "archive".to_string(),
                    role: "archive".to_string(),
                    label: "Archive".to_string(),
                },
            ],
            swimlanes: vec![Swimlane {
                id: "default".to_string(),
                label: String::new(),
                is_default: true,
            }],
            projects,
            ignored_project_directories,
            updated_at: "now".to_string(),
        }
    }

    fn project(id: &str, directory_name: &str) -> Project {
        Project {
            id: id.to_string(),
            title: directory_name.to_string(),
            description: String::new(),
            directory_name: directory_name.to_string(),
            location_id: "column_a".to_string(),
            swimlane_id: "default".to_string(),
            order: 1.0,
            priority: None,
            start_date: None,
            end_date: None,
            due_date: None,
            tags: Vec::new(),
            checklist: Vec::<ChecklistItem>::new(),
            blocker_project_ids: Vec::new(),
            created_at: "now".to_string(),
            updated_at: "now".to_string(),
        }
    }

    fn write_marker(directory_path: &Path, workspace_id: &str, project_id: &str) {
        let marker = ProjectMarkerFile {
            schema_version: CURRENT_SCHEMA_VERSION,
            project_id: project_id.to_string(),
            workspace_id: workspace_id.to_string(),
        };
        let contents = serde_json::to_string_pretty(&marker).unwrap();
        fs::write(directory_path.join(PROJECT_MARKER_FILE_NAME), contents).unwrap();
    }

    struct TestWorkspaceRoot {
        path: std::path::PathBuf,
    }

    impl TestWorkspaceRoot {
        fn new(name: &str) -> Self {
            let unique_suffix = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let path = std::env::temp_dir()
                .join(format!("mminute-reconciliation-{name}-{unique_suffix}",));
            fs::create_dir(&path).unwrap();
            Self { path }
        }

        fn path(&self) -> &Path {
            &self.path
        }
    }

    impl Drop for TestWorkspaceRoot {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }
}
