import { invoke } from "@tauri-apps/api/core";
import {
  type Priority,
  type RecentWorkspace,
  type WorkspaceFileV1,
} from "../types/workspace";

export type OpenWorkspaceResult = {
  workspacePath: string;
  workspace: WorkspaceFileV1;
  discoveredDirectories: string[];
  missingProjectDirectoryIds: string[];
  renamedDirectoryCandidates: RenamedDirectoryCandidate[];
  created: boolean;
};

export type WorkspaceMutationResult = {
  workspace: WorkspaceFileV1;
  discoveredDirectories: string[];
  missingProjectDirectoryIds: string[];
  renamedDirectoryCandidates: RenamedDirectoryCandidate[];
};

export type RenamedDirectoryCandidate = {
  projectId: string;
  oldDirectoryName: string;
  newDirectoryName: string;
};

export function getRecentWorkspaces() {
  return invoke<RecentWorkspace[]>("get_recent_workspaces");
}

export function openWorkspace(path: string) {
  return invoke<OpenWorkspaceResult>("open_workspace", { path });
}

export function saveWorkspace(path: string, workspace: WorkspaceFileV1) {
  return invoke<void>("save_workspace", { path, workspace });
}

export function startWorkspaceWatcher(path: string) {
  return invoke<void>("start_workspace_watcher", { path });
}

export function stopWorkspaceWatcher() {
  return invoke<void>("stop_workspace_watcher");
}

export function importDirectory(path: string, directoryName: string) {
  return invoke<WorkspaceMutationResult>("import_directory", {
    path,
    directoryName,
  });
}

export function ignoreDirectory(path: string, directoryName: string) {
  return invoke<WorkspaceMutationResult>("ignore_directory", {
    path,
    directoryName,
  });
}

export function unignoreDirectory(path: string, directoryName: string) {
  return invoke<WorkspaceMutationResult>("unignore_directory", {
    path,
    directoryName,
  });
}

export function deleteIgnoredDirectory(path: string, directoryName: string) {
  return invoke<WorkspaceMutationResult>("delete_ignored_directory", {
    path,
    directoryName,
  });
}

export type CreateProjectInput = {
  title: string;
  description: string;
  swimlaneId: string | null;
  startDate: string | null;
  endDate: string | null;
  dueDate: string | null;
  priority: Priority | null;
  tags: string[];
};

export function createProject(path: string, input: CreateProjectInput) {
  return invoke<WorkspaceMutationResult>("create_project", { path, input });
}

export type DeleteProjectInput = {
  projectId: string;
  deleteDirectory: boolean;
};

export function deleteProject(path: string, input: DeleteProjectInput) {
  return invoke<WorkspaceMutationResult>("delete_project", { path, input });
}

export function recreateProjectDirectory(path: string, projectId: string) {
  return invoke<WorkspaceMutationResult>("recreate_project_directory", {
    path,
    projectId,
  });
}

export function acceptProjectDirectoryRename(
  path: string,
  projectId: string,
  newDirectoryName: string,
) {
  return invoke<WorkspaceMutationResult>("accept_project_directory_rename", {
    path,
    projectId,
    newDirectoryName,
  });
}

export type RenameProjectDirectoryInput = {
  projectId: string;
  newDirectoryName: string;
};

export function renameProjectDirectory(
  path: string,
  input: RenameProjectDirectoryInput,
) {
  return invoke<WorkspaceMutationResult>("rename_project_directory", {
    path,
    input,
  });
}

export type MoveProjectLocationInput = {
  projectId: string;
  workspace: WorkspaceFileV1;
};

export function moveProjectLocation(
  path: string,
  input: MoveProjectLocationInput,
) {
  return invoke<WorkspaceMutationResult>("move_project_location", {
    path,
    input,
  });
}
