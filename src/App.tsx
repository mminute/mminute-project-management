import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { AppShell } from "./app/AppShell";
import { type AppView, navigationItems } from "./app/navigation";
import { LaunchView } from "./features/workspace/LaunchView";
import {
  openWorkspace,
  type RenamedDirectoryCandidate,
  startWorkspaceWatcher,
  stopWorkspaceWatcher,
} from "./lib/api";
import { type WorkspaceFileV1 } from "./types/workspace";
import "./App.css";

type AppMenuPayload = {
  id: "file.openWorkspace" | "help.keyboardNavigation";
};

type WorkspaceReconciliationPayload = {
  workspacePath: string;
  discoveredDirectories: string[];
  missingProjectDirectoryIds: string[];
  renamedDirectoryCandidates: RenamedDirectoryCandidate[];
};

function App() {
  const [activeView, setActiveView] = useState<AppView>("board");
  const [detailReturnView, setDetailReturnView] = useState<AppView>("board");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null,
  );
  const [workspacePath, setWorkspacePath] = useState<string | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceFileV1 | null>(null);
  const [discoveredDirectories, setDiscoveredDirectories] = useState<string[]>(
    [],
  );
  const [missingProjectDirectoryIds, setMissingProjectDirectoryIds] = useState<
    string[]
  >([]);
  const [renamedDirectoryCandidates, setRenamedDirectoryCandidates] = useState<
    RenamedDirectoryCandidate[]
  >([]);

  async function openWorkspaceFromPath(path: string) {
    const result = await openWorkspace(path);
    setWorkspacePath(result.workspacePath);
    setWorkspace(result.workspace);
    setDiscoveredDirectories(result.discoveredDirectories);
    setMissingProjectDirectoryIds(result.missingProjectDirectoryIds);
    setRenamedDirectoryCandidates(result.renamedDirectoryCandidates);
    setSelectedProjectId(null);
    setDetailReturnView("board");
    setActiveView("board");
  }

  async function handleMenuOpenWorkspace() {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Choose workspace directory",
    });

    if (typeof selected !== "string") {
      return;
    }

    try {
      await openWorkspaceFromPath(selected);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Unable to open workspace.",
      );
    }
  }

  useEffect(() => {
    const unlistenPromise = listen<AppMenuPayload>("app-menu", (event) => {
      if (event.payload.id === "file.openWorkspace") {
        void handleMenuOpenWorkspace();
        return;
      }

      if (event.payload.id === "help.keyboardNavigation") {
        setActiveView("help");
      }
    });

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    if (!workspacePath) {
      return;
    }

    void startWorkspaceWatcher(workspacePath);

    return () => {
      void stopWorkspaceWatcher();
    };
  }, [workspacePath]);

  useEffect(() => {
    const unlistenPromise = listen<WorkspaceReconciliationPayload>(
      "workspace-reconciliation",
      (event) => {
        if (event.payload.workspacePath !== workspacePath) {
          return;
        }

        setDiscoveredDirectories(event.payload.discoveredDirectories);
        setMissingProjectDirectoryIds(event.payload.missingProjectDirectoryIds);
        setRenamedDirectoryCandidates(event.payload.renamedDirectoryCandidates);
      },
    );

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, [workspacePath]);

  if (!workspacePath || !workspace) {
    return (
      <LaunchView
        onWorkspaceOpened={(openedPath, openedWorkspace) => {
          setWorkspacePath(openedPath);
          setWorkspace(openedWorkspace);
        }}
        onWorkspaceReconciled={(directories, projectIds, candidates) => {
          setDiscoveredDirectories(directories);
          setMissingProjectDirectoryIds(projectIds);
          setRenamedDirectoryCandidates(candidates);
        }}
      />
    );
  }

  return (
    <AppShell
      activeView={activeView}
      navigationItems={navigationItems}
      onNavigate={setActiveView}
      discoveredDirectories={discoveredDirectories}
      onDiscoveredDirectoriesChanged={setDiscoveredDirectories}
      missingProjectDirectoryIds={missingProjectDirectoryIds}
      onMissingProjectDirectoryIdsChanged={setMissingProjectDirectoryIds}
      renamedDirectoryCandidates={renamedDirectoryCandidates}
      onRenamedDirectoryCandidatesChanged={setRenamedDirectoryCandidates}
      onProjectSelected={(projectId) => {
        setDetailReturnView(activeView);
        setSelectedProjectId(projectId);
        setActiveView("projectDetail");
      }}
      detailReturnView={detailReturnView}
      searchQuery={searchQuery}
      onSearchQueryChanged={setSearchQuery}
      onWorkspaceChanged={setWorkspace}
      selectedProjectId={selectedProjectId}
      workspace={workspace}
      workspacePath={workspacePath}
    />
  );
}

export default App;
