import { useState } from "react";
import {
  acceptProjectDirectoryRename,
  deleteIgnoredDirectory,
  deleteProject,
  ignoreDirectory,
  importDirectory,
  recreateProjectDirectory,
  unignoreDirectory,
  type RenamedDirectoryCandidate,
} from "../../lib/api";
import { type Project, type WorkspaceFileV1 } from "../../types/workspace";

type WorkspaceSettingsViewProps = {
  discoveredDirectories: string[];
  missingProjectDirectoryIds: string[];
  renamedDirectoryCandidates: RenamedDirectoryCandidate[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onMissingProjectDirectoryIdsChanged: (projectIds: string[]) => void;
  onRenamedDirectoryCandidatesChanged: (
    candidates: RenamedDirectoryCandidate[],
  ) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function WorkspaceSettingsView({
  discoveredDirectories,
  missingProjectDirectoryIds,
  renamedDirectoryCandidates,
  onDiscoveredDirectoriesChanged,
  onMissingProjectDirectoryIdsChanged,
  onRenamedDirectoryCandidatesChanged,
  onWorkspaceChanged,
  workspace,
  workspacePath,
}: WorkspaceSettingsViewProps) {
  const [status, setStatus] = useState("Workspace data is stored at the root.");
  const [busyDirectory, setBusyDirectory] = useState<string | null>(null);
  const [confirmDeleteDirectory, setConfirmDeleteDirectory] = useState<
    string | null
  >(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<
    string | null
  >(null);

  const missingProjects = missingProjectDirectoryIds
    .map((projectId) =>
      workspace.projects.find((project) => project.id === projectId),
    )
    .filter((project): project is Project => project !== undefined);

  async function runDirectoryAction(
    directoryName: string,
    action: "import" | "ignore" | "unignore" | "delete",
  ) {
    setBusyDirectory(directoryName);
    setStatus(`${actionDirectoryLabel(action)} ${directoryName}...`);

    try {
      const result =
        action === "import"
          ? await importDirectory(workspacePath, directoryName)
          : action === "ignore"
            ? await ignoreDirectory(workspacePath, directoryName)
            : action === "unignore"
              ? await unignoreDirectory(workspacePath, directoryName)
              : await deleteIgnoredDirectory(workspacePath, directoryName);

      onWorkspaceChanged(result.workspace);
      onDiscoveredDirectoriesChanged(result.discoveredDirectories);
      onMissingProjectDirectoryIdsChanged(result.missingProjectDirectoryIds);
      onRenamedDirectoryCandidatesChanged(result.renamedDirectoryCandidates);
      setConfirmDeleteDirectory(null);
      setStatus(`${directoryName} updated.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : `Unable to update ${directoryName}.`);
    } finally {
      setBusyDirectory(null);
    }
  }

  async function runMissingProjectAction(
    projectId: string,
    action: "recreate" | "deleteRecord",
  ) {
    const project = workspace.projects.find((candidate) => candidate.id === projectId);
    if (!project) {
      setStatus("Project record no longer exists.");
      return;
    }

    setBusyDirectory(project.directoryName);
    setStatus(
      action === "recreate"
        ? `Recreating ${project.directoryName}...`
        : `Deleting ${project.title} record...`,
    );

    try {
      const result =
        action === "recreate"
          ? await recreateProjectDirectory(workspacePath, projectId)
          : await deleteProject(workspacePath, {
              projectId,
              deleteDirectory: false,
            });

      onWorkspaceChanged(result.workspace);
      onDiscoveredDirectoriesChanged(result.discoveredDirectories);
      onMissingProjectDirectoryIdsChanged(result.missingProjectDirectoryIds);
      onRenamedDirectoryCandidatesChanged(result.renamedDirectoryCandidates);
      setConfirmDeleteProjectId(null);
      setStatus(`${project.title} updated.`);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : `Unable to update ${project.title}.`,
      );
    } finally {
      setBusyDirectory(null);
    }
  }

  async function handleRenamedDirectoryAccepted(
    candidate: RenamedDirectoryCandidate,
  ) {
    const project = workspace.projects.find(
      (workspaceProject) => workspaceProject.id === candidate.projectId,
    );
    if (!project) {
      setStatus("Project record no longer exists.");
      return;
    }

    setBusyDirectory(candidate.newDirectoryName);
    setStatus(`Updating ${project.title} folder location...`);

    try {
      const result = await acceptProjectDirectoryRename(
        workspacePath,
        candidate.projectId,
        candidate.newDirectoryName,
      );

      onWorkspaceChanged(result.workspace);
      onDiscoveredDirectoriesChanged(result.discoveredDirectories);
      onMissingProjectDirectoryIdsChanged(result.missingProjectDirectoryIds);
      onRenamedDirectoryCandidatesChanged(result.renamedDirectoryCandidates);
      setStatus(`${project.title} folder location updated.`);
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : `Unable to update ${project.title} folder location.`,
      );
    } finally {
      setBusyDirectory(null);
    }
  }

  return (
    <section className="content-view" aria-labelledby="workspace-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Workspace</p>
          <h2 id="workspace-heading">{workspace.workspaceName}</h2>
        </div>
      </div>

      <div className="settings-layout">
        <section className="settings-section">
          <h3>Workspace file</h3>
          <p>{workspacePath}/mminute-project-manager.json</p>
        </section>

        <section className="settings-section">
          <h3>Discovered directories</h3>
          {discoveredDirectories.length > 0 ? (
            <ul className="directory-list">
              {discoveredDirectories.map((directoryName) => (
                <li key={directoryName}>
                  <span>{directoryName}</span>
                  <div className="row-actions">
                    <button
                      className="secondary-button"
                      disabled={busyDirectory === directoryName}
                      onClick={() => runDirectoryAction(directoryName, "ignore")}
                      type="button"
                    >
                      Ignore
                    </button>
                    <button
                      className="primary-button"
                      disabled={busyDirectory === directoryName}
                      onClick={() => runDirectoryAction(directoryName, "import")}
                      type="button"
                    >
                      Import
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>No untracked project directories found.</p>
          )}
        </section>

        <section className="settings-section">
          <h3>Missing project folders</h3>
          {missingProjects.length > 0 ? (
            <ul className="directory-list">
              {missingProjects.map((project) => (
                <li key={project.id}>
                  <span>
                    {project.title} ({project.directoryName})
                  </span>
                  <div className="row-actions">
                    <button
                      className="secondary-button"
                      disabled={busyDirectory === project.directoryName}
                      onClick={() => runMissingProjectAction(project.id, "recreate")}
                      type="button"
                    >
                      Recreate Folder
                    </button>
                    {confirmDeleteProjectId === project.id ? (
                      <>
                        <button
                          className="secondary-button"
                          disabled={busyDirectory === project.directoryName}
                          onClick={() => setConfirmDeleteProjectId(null)}
                          type="button"
                        >
                          Cancel
                        </button>
                        <button
                          className="danger-button"
                          disabled={busyDirectory === project.directoryName}
                          onClick={() =>
                            runMissingProjectAction(project.id, "deleteRecord")
                          }
                          type="button"
                        >
                          Confirm Delete Record
                        </button>
                      </>
                    ) : (
                      <button
                        className="secondary-button"
                        disabled={busyDirectory === project.directoryName}
                        onClick={() => setConfirmDeleteProjectId(project.id)}
                        type="button"
                      >
                        Delete Record
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>No missing project folders.</p>
          )}
        </section>

        <section className="settings-section">
          <h3>Renamed project folders</h3>
          {renamedDirectoryCandidates.length > 0 ? (
            <ul className="directory-list">
              {renamedDirectoryCandidates.map((candidate) => {
                const project = workspace.projects.find(
                  (workspaceProject) =>
                    workspaceProject.id === candidate.projectId,
                );

                return (
                  <li key={`${candidate.projectId}-${candidate.newDirectoryName}`}>
                    <span>
                      {project?.title ?? "Unknown project"}:{" "}
                      {candidate.oldDirectoryName} {"->"}{" "}
                      {candidate.newDirectoryName}
                    </span>
                    <div className="row-actions">
                      <button
                        className="primary-button"
                        disabled={busyDirectory === candidate.newDirectoryName}
                        onClick={() => void handleRenamedDirectoryAccepted(candidate)}
                        type="button"
                      >
                        Update Record
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>No renamed project folders.</p>
          )}
        </section>

        <section className="settings-section">
          <h3>Ignored directories</h3>
          {workspace.ignoredProjectDirectories.length > 0 ? (
            <ul className="directory-list">
              {workspace.ignoredProjectDirectories.map((ignored) => (
                <li key={ignored.directoryName}>
                  <span>{ignored.directoryName}</span>
                  <div className="row-actions">
                    <button
                      className="secondary-button"
                      disabled={busyDirectory === ignored.directoryName}
                      onClick={() =>
                        runDirectoryAction(ignored.directoryName, "unignore")
                      }
                      type="button"
                    >
                      Unignore
                    </button>
                    {confirmDeleteDirectory === ignored.directoryName ? (
                      <>
                        <button
                          className="secondary-button"
                          disabled={busyDirectory === ignored.directoryName}
                          onClick={() => setConfirmDeleteDirectory(null)}
                          type="button"
                        >
                          Cancel
                        </button>
                        <button
                          className="danger-button"
                          disabled={busyDirectory === ignored.directoryName}
                          onClick={() =>
                            runDirectoryAction(ignored.directoryName, "delete")
                          }
                          type="button"
                        >
                          Confirm Delete
                        </button>
                      </>
                    ) : (
                      <button
                        className="secondary-button"
                        disabled={busyDirectory === ignored.directoryName}
                        onClick={() =>
                          setConfirmDeleteDirectory(ignored.directoryName)
                        }
                        type="button"
                      >
                        Delete Folder
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>No ignored directories.</p>
          )}
        </section>
      </div>

      <p className="status-line" role="status">
        {status}
      </p>
    </section>
  );
}

function actionDirectoryLabel(
  action: "import" | "ignore" | "unignore" | "delete",
) {
  switch (action) {
    case "import":
      return "Importing";
    case "ignore":
      return "Ignoring";
    case "unignore":
      return "Unignoring";
    case "delete":
      return "Deleting";
  }
}
