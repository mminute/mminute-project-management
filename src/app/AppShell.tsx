import { BoardPreview } from "../features/board/BoardPreview";
import { HelpView } from "../features/help/HelpView";
import {
  getSystemLocationProjects,
  ProjectListView,
} from "../features/projects/ProjectListView";
import { ProjectCreateView } from "../features/projects/ProjectCreateView";
import { ProjectDetailView } from "../features/projects/ProjectDetailView";
import { SearchView } from "../features/search/SearchView";
import { PlaceholderView } from "../features/workspace/PlaceholderView";
import { WorkspaceSettingsView } from "../features/workspace/WorkspaceSettingsView";
import { type WorkspaceFileV1 } from "../types/workspace";
import { type AppView, type NavigationItem } from "./navigation";

type AppShellProps = {
  activeView: AppView;
  detailReturnView: AppView;
  discoveredDirectories: string[];
  navigationItems: NavigationItem[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onNavigate: (view: AppView) => void;
  onProjectSelected: (projectId: string) => void;
  onSearchQueryChanged: (query: string) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  searchQuery: string;
  selectedProjectId: string | null;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function AppShell({
  activeView,
  detailReturnView,
  discoveredDirectories,
  navigationItems,
  onDiscoveredDirectoriesChanged,
  onNavigate,
  onProjectSelected,
  onSearchQueryChanged,
  onWorkspaceChanged,
  searchQuery,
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
          detailReturnView,
          discoveredDirectories,
          onDiscoveredDirectoriesChanged,
          onNavigate,
          onProjectSelected,
          onSearchQueryChanged,
          onWorkspaceChanged,
          searchQuery,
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
  detailReturnView: AppView;
  discoveredDirectories: string[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onNavigate: (view: AppView) => void;
  onProjectSelected: (projectId: string) => void;
  onSearchQueryChanged: (query: string) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  searchQuery: string;
  selectedProjectId: string | null;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

function renderView({
  activeView,
  detailReturnView,
  discoveredDirectories,
  onDiscoveredDirectoriesChanged,
  onNavigate,
  onProjectSelected,
  onSearchQueryChanged,
  onWorkspaceChanged,
  searchQuery,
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
          onWorkspaceChanged={onWorkspaceChanged}
          workspace={workspace}
          workspacePath={workspacePath}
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
          onBack={() => onNavigate(getSafeDetailReturnView(detailReturnView))}
          onDiscoveredDirectoriesChanged={onDiscoveredDirectoriesChanged}
          onProjectDeleted={(updatedWorkspace) => {
            onWorkspaceChanged(updatedWorkspace);
            onNavigate(getSafeDetailReturnView(detailReturnView));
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
        <SearchView
          onOpenProject={onProjectSelected}
          onQueryChanged={onSearchQueryChanged}
          query={searchQuery}
          workspace={workspace}
        />
      );
    case "icebox":
      return (
        <ProjectListView
          description="Projects outside the active board that you do not intend to work on right now."
          emptyMessage="No projects are in Icebox."
          eyebrow="Icebox"
          onOpenProject={onProjectSelected}
          projects={getSystemLocationProjects(workspace, "icebox")}
          title={getSystemLocationLabel(workspace, "icebox")}
        />
      );
    case "archive":
      return (
        <ProjectListView
          description="Completed projects kept outside the active board for reference."
          emptyMessage="No projects are archived."
          eyebrow="Archive"
          onOpenProject={onProjectSelected}
          projects={getSystemLocationProjects(workspace, "archive")}
          title={getSystemLocationLabel(workspace, "archive")}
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

function getSafeDetailReturnView(view: AppView) {
  return view === "projectDetail" || view === "createProject" ? "board" : view;
}

function getSystemLocationLabel(
  workspace: WorkspaceFileV1,
  systemLocationId: "icebox" | "archive",
) {
  return (
    workspace.systemLocations.find((location) => location.id === systemLocationId)
      ?.label ?? systemLocationId
  );
}
