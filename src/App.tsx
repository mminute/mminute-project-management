import { useState } from "react";
import { AppShell } from "./app/AppShell";
import { type AppView, navigationItems } from "./app/navigation";
import { LaunchView } from "./features/workspace/LaunchView";
import { type WorkspaceFileV1 } from "./types/workspace";
import "./App.css";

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

  if (!workspacePath || !workspace) {
    return (
      <LaunchView
        onWorkspaceOpened={(openedPath, openedWorkspace) => {
          setWorkspacePath(openedPath);
          setWorkspace(openedWorkspace);
        }}
        onWorkspaceReconciled={setDiscoveredDirectories}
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
