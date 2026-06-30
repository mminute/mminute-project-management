use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub const WORKSPACE_DATA_FILE_NAME: &str = "mminute-project-manager.json";
pub const PROJECT_MARKER_FILE_NAME: &str = ".mminute-project.json";
pub const ARCHIVE_DIRECTORY_NAME: &str = "ARCHIVE";
pub const ICEBOX_DIRECTORY_NAME: &str = "ICEBOX";
pub const CURRENT_SCHEMA_VERSION: u16 = 1;
static ID_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ColumnLocation {
    pub id: String,
    pub label: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SystemLocation {
    pub id: String,
    pub role: String,
    pub label: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Swimlane {
    pub id: String,
    pub label: String,
    pub is_default: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChecklistItem {
    pub id: String,
    pub title: String,
    pub completed: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub title: String,
    pub description: String,
    pub directory_name: String,
    pub location_id: String,
    pub swimlane_id: String,
    pub order: f64,
    pub priority: Option<String>,
    #[serde(default)]
    pub start_date: Option<String>,
    #[serde(default)]
    pub end_date: Option<String>,
    pub due_date: Option<String>,
    pub tags: Vec<String>,
    pub checklist: Vec<ChecklistItem>,
    pub blocker_project_ids: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct IgnoredProjectDirectory {
    pub directory_name: String,
    pub marker_project_id: Option<String>,
    pub ignored_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFile {
    pub schema_version: u16,
    pub workspace_id: String,
    pub workspace_name: String,
    pub columns: Vec<ColumnLocation>,
    pub system_locations: Vec<SystemLocation>,
    pub swimlanes: Vec<Swimlane>,
    pub projects: Vec<Project>,
    pub ignored_project_directories: Vec<IgnoredProjectDirectory>,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectMarkerFile {
    pub schema_version: u16,
    pub project_id: String,
    pub workspace_id: String,
}

impl WorkspaceFile {
    pub fn new(workspace_name: String) -> Self {
        let now = timestamp();

        Self {
            schema_version: CURRENT_SCHEMA_VERSION,
            workspace_id: new_id("workspace"),
            workspace_name,
            columns: vec![
                ColumnLocation {
                    id: new_id("column"),
                    label: "Backlog".to_string(),
                },
                ColumnLocation {
                    id: new_id("column"),
                    label: "To Do".to_string(),
                },
                ColumnLocation {
                    id: new_id("column"),
                    label: "In Progress".to_string(),
                },
                ColumnLocation {
                    id: new_id("column"),
                    label: "Complete".to_string(),
                },
            ],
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
            projects: Vec::new(),
            ignored_project_directories: Vec::new(),
            updated_at: now,
        }
    }

    pub fn normalize(&mut self) {
        for swimlane in &mut self.swimlanes {
            if swimlane.is_default && swimlane.label == "Default" {
                swimlane.label.clear();
            }
        }
    }
}

pub fn new_id(prefix: &str) -> String {
    let counter = ID_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{prefix}_{}_{}", timestamp_millis(), counter)
}

pub fn timestamp() -> String {
    timestamp_millis().to_string()
}

fn timestamp_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or_default()
}
