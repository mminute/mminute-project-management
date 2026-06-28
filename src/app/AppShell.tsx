import { BoardPreview } from "../features/board/BoardPreview";
import { HelpView } from "../features/help/HelpView";
import { ProjectCreateView } from "../features/projects/ProjectCreateView";
import { ProjectDetailView } from "../features/projects/ProjectDetailView";
import { PlaceholderView } from "../features/workspace/PlaceholderView";
import { WorkspaceSettingsView } from "../features/workspace/WorkspaceSettingsView";
import { type WorkspaceFileV1 } from "../types/workspace";
import { type AppView, type NavigationItem } from "./navigation";

type AppShellProps = {
  activeView: AppView;
  discoveredDirectories: string[];
  navigationItems: NavigationItem[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onNavigate: (view: AppView) => void;
  onProjectSelected: (projectId: string) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  selectedProjectId: string | null;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function AppShell({
  activeView,
  discoveredDirectories,
  navigationItems,
  onDiscoveredDirectoriesChanged,
  onNavigate,
  onProjectSelected,
  onWorkspaceChanged,
  selectedProjectId,
  workspace,
  workspacePath,
}: AppShellProps) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand-block">
          <span className="brand-mark" aria-hidden="true">
            M
          </span>
          <div>
            <h1>Mminute</h1>
            <p>{workspace.workspaceName}</p>
          </div>
        </div>

        <nav className="top-nav" aria-label="Primary navigation">
          {navigationItems.map((item) => (
            <button
              aria-current={activeView === item.id ? "page" : undefined}
              className="nav-button"
              key={item.id}
              onClick={() => onNavigate(item.id)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="app-main">
        {renderView({
          activeView,
          discoveredDirectories,
          onDiscoveredDirectoriesChanged,
          onNavigate,
          onProjectSelected,
          onWorkspaceChanged,
          selectedProjectId,
          workspace,
          workspacePath,
        })}
      </main>
    </div>
  );
}

type RenderViewOptions = {
  activeView: AppView;
  discoveredDirectories: string[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onNavigate: (view: AppView) => void;
  onProjectSelected: (projectId: string) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  selectedProjectId: string | null;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

function renderView({
  activeView,
  discoveredDirectories,
  onDiscoveredDirectoriesChanged,
  onNavigate,
  onProjectSelected,
  onWorkspaceChanged,
  selectedProjectId,
  workspace,
  workspacePath,
}: RenderViewOptions) {
  switch (activeView) {
    case "board":
      return (
        <BoardPreview
          onCreateProject={() => onNavigate("createProject")}
          onOpenProject={onProjectSelected}
          workspace={workspace}
        />
      );
    case "createProject":
      return (
        <ProjectCreateView
          onCancel={() => onNavigate("board")}
          onDiscoveredDirectoriesChanged={onDiscoveredDirectoriesChanged}
          onProjectCreated={(updatedWorkspace) => {
            onWorkspaceChanged(updatedWorkspace);
            onNavigate("board");
          }}
          workspacePath={workspacePath}
        />
      );
    case "projectDetail": {
      const project = workspace.projects.find(
        (candidate) => candidate.id === selectedProjectId,
      );

      if (!project) {
        return (
          <PlaceholderView
            eyebrow="Project"
            title="Project not found"
            description="The selected project is no longer available."
          />
        );
      }

      return (
        <ProjectDetailView
          onBack={() => onNavigate("board")}
          onDiscoveredDirectoriesChanged={onDiscoveredDirectoriesChanged}
          onProjectDeleted={(updatedWorkspace) => {
            onWorkspaceChanged(updatedWorkspace);
            onNavigate("board");
          }}
          onWorkspaceChanged={onWorkspaceChanged}
          project={project}
          workspace={workspace}
          workspacePath={workspacePath}
        />
      );
    }
    case "search":
      return (
        <PlaceholderView
          eyebrow="Search"
          title="Find projects"
          description="Fuzzy search across project titles, descriptions, and tags will live here."
        />
      );
    case "icebox":
      return (
        <PlaceholderView
          eyebrow="Icebox"
          title="Paused projects"
          description="Projects outside the active board will use the same card summary pattern."
        />
      );
    case "archive":
      return (
        <PlaceholderView
          eyebrow="Archive"
          title="Reference projects"
          description="Completed projects kept for reference will be shown here."
        />
      );
    case "workspace":
      return (
        <WorkspaceSettingsView
          discoveredDirectories={discoveredDirectories}
          onDiscoveredDirectoriesChanged={onDiscoveredDirectoriesChanged}
          onWorkspaceChanged={onWorkspaceChanged}
          workspace={workspace}
          workspacePath={workspacePath}
        />
      );
    case "help":
      return <HelpView />;
  }
}
