import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  getRecentWorkspaces,
  openWorkspace,
  type RenamedDirectoryCandidate,
} from "../../lib/api";
import { type RecentWorkspace, type WorkspaceFileV1 } from "../../types/workspace";

type LaunchViewProps = {
  onWorkspaceOpened: (workspacePath: string, workspace: WorkspaceFileV1) => void;
  onWorkspaceReconciled: (
    discoveredDirectories: string[],
    missingProjectDirectoryIds: string[],
    renamedDirectoryCandidates: RenamedDirectoryCandidate[],
  ) => void;
};

export function LaunchView({
  onWorkspaceOpened,
  onWorkspaceReconciled,
}: LaunchViewProps) {
  const [recentWorkspaces, setRecentWorkspaces] = useState<RecentWorkspace[]>([]);
  const [selectedPath, setSelectedPath] = useState("");
  const [pickedPath, setPickedPath] = useState("");
  const [status, setStatus] = useState("Choose a workspace directory to begin.");
  const [isOpening, setIsOpening] = useState(false);

  useEffect(() => {
    getRecentWorkspaces()
      .then((workspaces) => {
        setRecentWorkspaces(workspaces);
        setSelectedPath(workspaces[0]?.path ?? "");
      })
      .catch((error: unknown) => {
        setStatus(error instanceof Error ? error.message : "Unable to load recent workspaces.");
      });
  }, []);

  const pathToOpen = pickedPath || selectedPath;

  async function handleChooseDirectory() {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Choose workspace directory",
    });

    if (typeof selected === "string") {
      setPickedPath(selected);
      setStatus("Workspace directory selected.");
    }
  }

  async function handleOpenWorkspace() {
    if (!pathToOpen) {
      setStatus("Enter or select a workspace path.");
      return;
    }

    setIsOpening(true);
    setStatus("Opening workspace...");
    try {
      const result = await openWorkspace(pathToOpen);
      const discoveredCount = result.discoveredDirectories.length;
      const missingCount = result.missingProjectDirectoryIds.length;
      setStatus(
        discoveredCount > 0
          ? `Workspace opened. ${discoveredCount} directories are available to import.`
          : missingCount > 0
            ? `Workspace opened. ${missingCount} project folders are missing.`
          : "Workspace opened.",
      );
      onWorkspaceOpened(result.workspacePath, result.workspace);
      onWorkspaceReconciled(
        result.discoveredDirectories,
        result.missingProjectDirectoryIds,
        result.renamedDirectoryCandidates,
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to open workspace.");
    } finally {
      setIsOpening(false);
    }
  }

  return (
    <main className="launch-screen">
      <section className="launch-panel" aria-labelledby="launch-heading">
        <div>
          <p className="eyebrow">Mminute</p>
          <h1 id="launch-heading">Open a workspace</h1>
          <p className="launch-copy">
            A workspace is a local directory containing project folders and
            `mminute-project-manager.json`.
          </p>
        </div>

        {recentWorkspaces.length > 0 ? (
          <label className="field">
            <span>Recent workspaces</span>
            <select
              value={selectedPath}
              onChange={(event) => setSelectedPath(event.currentTarget.value)}
            >
              {recentWorkspaces.map((workspace) => (
                <option key={workspace.path} value={workspace.path}>
                  {workspace.label} - {workspace.path}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className="field">
          <span>Selected workspace</span>
          <input
            readOnly
            placeholder="Choose a directory or select a recent workspace"
            value={pickedPath || selectedPath}
          />
        </label>

        <div className="launch-actions">
          <button
            className="secondary-button"
            onClick={handleChooseDirectory}
            type="button"
          >
            Choose Directory
          </button>
          <button
            className="primary-button"
            disabled={isOpening}
            onClick={handleOpenWorkspace}
            type="button"
          >
            {isOpening ? "Opening..." : "Open Workspace"}
          </button>
        </div>

        <p className="status-line" role="status">
          {status}
        </p>
      </section>
    </main>
  );
}
