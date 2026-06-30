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
import { saveWorkspace, type RenamedDirectoryCandidate } from "../lib/api";
import { type WorkspaceFileV1 } from "../types/workspace";
import { type AppView, type NavigationItem } from "./navigation";

type AppShellProps = {
  activeView: AppView;
  detailReturnView: AppView;
  discoveredDirectories: string[];
  navigationItems: NavigationItem[];
  missingProjectDirectoryIds: string[];
  renamedDirectoryCandidates: RenamedDirectoryCandidate[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onMissingProjectDirectoryIdsChanged: (projectIds: string[]) => void;
  onRenamedDirectoryCandidatesChanged: (
    candidates: RenamedDirectoryCandidate[],
  ) => void;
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
  missingProjectDirectoryIds,
  renamedDirectoryCandidates,
  onDiscoveredDirectoriesChanged,
  onMissingProjectDirectoryIdsChanged,
  onRenamedDirectoryCandidatesChanged,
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
              {getNavigationLabel(item, workspace)}
            </button>
          ))}
        </nav>
      </header>

      <main className="app-main">
        {discoveredDirectories.length > 0 ||
        missingProjectDirectoryIds.length > 0 ||
        renamedDirectoryCandidates.length > 0 ? (
          <ReconciliationBanner
            discoveredDirectoryCount={discoveredDirectories.length}
            missingProjectDirectoryCount={missingProjectDirectoryIds.length}
            renamedDirectoryCount={renamedDirectoryCandidates.length}
            onReview={() => onNavigate("workspace")}
          />
        ) : null}
        {renderView({
          activeView,
          detailReturnView,
          discoveredDirectories,
          missingProjectDirectoryIds,
          renamedDirectoryCandidates,
          onDiscoveredDirectoriesChanged,
          onMissingProjectDirectoryIdsChanged,
          onRenamedDirectoryCandidatesChanged,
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

function getNavigationLabel(item: NavigationItem, workspace: WorkspaceFileV1) {
  if (item.id === "icebox" || item.id === "archive") {
    return getSystemLocationLabel(workspace, item.id);
  }

  return item.label;
}

type ReconciliationBannerProps = {
  discoveredDirectoryCount: number;
  missingProjectDirectoryCount: number;
  renamedDirectoryCount: number;
  onReview: () => void;
};

function ReconciliationBanner({
  discoveredDirectoryCount,
  missingProjectDirectoryCount,
  renamedDirectoryCount,
  onReview,
}: ReconciliationBannerProps) {
  const messageParts = [];

  if (discoveredDirectoryCount > 0) {
    messageParts.push(
      `${discoveredDirectoryCount} untracked ${
        discoveredDirectoryCount === 1 ? "directory" : "directories"
      }`,
    );
  }

  if (missingProjectDirectoryCount > 0) {
    messageParts.push(
      `${missingProjectDirectoryCount} missing project ${
        missingProjectDirectoryCount === 1 ? "folder" : "folders"
      }`,
    );
  }

  if (renamedDirectoryCount > 0) {
    messageParts.push(
      `${renamedDirectoryCount} renamed project ${
        renamedDirectoryCount === 1 ? "folder" : "folders"
      }`,
    );
  }

  return (
    <section className="reconciliation-banner" aria-label="Workspace reconciliation">
      <div>
        <strong>Workspace needs review</strong>
        <p>{messageParts.join(" and ")} detected.</p>
      </div>
      <button className="secondary-button" onClick={onReview} type="button">
        Review
      </button>
    </section>
  );
}

type RenderViewOptions = {
  activeView: AppView;
  detailReturnView: AppView;
  discoveredDirectories: string[];
  missingProjectDirectoryIds: string[];
  renamedDirectoryCandidates: RenamedDirectoryCandidate[];
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onMissingProjectDirectoryIdsChanged: (projectIds: string[]) => void;
  onRenamedDirectoryCandidatesChanged: (
    candidates: RenamedDirectoryCandidate[],
  ) => void;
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
  missingProjectDirectoryIds,
  renamedDirectoryCandidates,
  onDiscoveredDirectoriesChanged,
  onMissingProjectDirectoryIdsChanged,
  onRenamedDirectoryCandidatesChanged,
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
          onMissingProjectDirectoryIdsChanged={onMissingProjectDirectoryIdsChanged}
          onRenamedDirectoryCandidatesChanged={onRenamedDirectoryCandidatesChanged}
          onProjectCreated={(updatedWorkspace) => {
            onWorkspaceChanged(updatedWorkspace);
            onNavigate("board");
          }}
          workspace={workspace}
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
          onMissingProjectDirectoryIdsChanged={onMissingProjectDirectoryIdsChanged}
          onRenamedDirectoryCandidatesChanged={onRenamedDirectoryCandidatesChanged}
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
          onLabelChanged={(label) =>
            updateSystemLocationLabel({
              label,
              onWorkspaceChanged,
              systemLocationId: "icebox",
              workspace,
              workspacePath,
            })
          }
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
          onLabelChanged={(label) =>
            updateSystemLocationLabel({
              label,
              onWorkspaceChanged,
              systemLocationId: "archive",
              workspace,
              workspacePath,
            })
          }
          onOpenProject={onProjectSelected}
          projects={getSystemLocationProjects(workspace, "archive")}
          title={getSystemLocationLabel(workspace, "archive")}
        />
      );
    case "workspace":
      return (
        <WorkspaceSettingsView
          discoveredDirectories={discoveredDirectories}
          missingProjectDirectoryIds={missingProjectDirectoryIds}
          renamedDirectoryCandidates={renamedDirectoryCandidates}
          onDiscoveredDirectoriesChanged={onDiscoveredDirectoriesChanged}
          onMissingProjectDirectoryIdsChanged={onMissingProjectDirectoryIdsChanged}
          onRenamedDirectoryCandidatesChanged={onRenamedDirectoryCandidatesChanged}
          onWorkspaceChanged={onWorkspaceChanged}
          workspace={workspace}
          workspacePath={workspacePath}
        />
      );
    case "help":
      return <HelpView />;
  }
}

type UpdateSystemLocationLabelOptions = {
  label: string;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  systemLocationId: "icebox" | "archive";
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

async function updateSystemLocationLabel({
  label,
  onWorkspaceChanged,
  systemLocationId,
  workspace,
  workspacePath,
}: UpdateSystemLocationLabelOptions) {
  const updatedWorkspace = {
    ...workspace,
    systemLocations: workspace.systemLocations.map((location) =>
      location.id === systemLocationId ? { ...location, label } : location,
    ),
    updatedAt: new Date().toISOString(),
  };

  await saveWorkspace(workspacePath, updatedWorkspace);
  onWorkspaceChanged(updatedWorkspace);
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
