#[derive(Debug, Default)]
pub struct ReconciliationSummary {
    pub unknown_directories: Vec<String>,
    pub missing_project_directory_ids: Vec<String>,
    pub renamed_directory_candidates: Vec<RenamedDirectoryCandidate>,
}

#[derive(Debug)]
pub struct RenamedDirectoryCandidate {
    pub project_id: String,
    pub old_directory_name: String,
    pub new_directory_name: String,
}
