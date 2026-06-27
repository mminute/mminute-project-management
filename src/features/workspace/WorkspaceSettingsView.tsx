import { useState } from "react";
import {
  ignoreDirectory,
  importDirectory,
  unignoreDirectory,
} from "../../lib/api";
import { type WorkspaceFileV1 } from "../../types/workspace";

type WorkspaceSettingsViewProps = {
  discoveredDirectories: string[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function WorkspaceSettingsView({
  discoveredDirectories,
  onDiscoveredDirectoriesChanged,
  onWorkspaceChanged,
  workspace,
  workspacePath,
}: WorkspaceSettingsViewProps) {
  const [status, setStatus] = useState("Workspace data is stored at the root.");
  const [busyDirectory, setBusyDirectory] = useState<string | null>(null);

  async function runDirectoryAction(
    directoryName: string,
    action: "import" | "ignore" | "unignore",
  ) {
    setBusyDirectory(directoryName);
    setStatus(`${actionDirectoryLabel(action)} ${directoryName}...`);

    try {
      const result =
        action === "import"
          ? await importDirectory(workspacePath, directoryName)
          : action === "ignore"
            ? await ignoreDirectory(workspacePath, directoryName)
            : await unignoreDirectory(workspacePath, directoryName);

      onWorkspaceChanged(result.workspace);
      onDiscoveredDirectoriesChanged(result.discoveredDirectories);
      setStatus(`${directoryName} updated.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : `Unable to update ${directoryName}.`);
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
          <h3>Ignored directories</h3>
          {workspace.ignoredProjectDirectories.length > 0 ? (
            <ul className="directory-list">
              {workspace.ignoredProjectDirectories.map((ignored) => (
                <li key={ignored.directoryName}>
                  <span>{ignored.directoryName}</span>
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

function actionDirectoryLabel(action: "import" | "ignore" | "unignore") {
  switch (action) {
    case "import":
      return "Importing";
    case "ignore":
      return "Ignoring";
    case "unignore":
      return "Unignoring";
  }
}
