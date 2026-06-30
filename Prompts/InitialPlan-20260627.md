# Mminute Project Management - Initial Engineering Design

## 1. Goal

Build the first working version of a desktop project management app using Tauri, TypeScript, React, and shadcn/ui.

The app manages one local workspace at a time. A workspace is a user-selected directory. The workspace root contains:

- A visible app data file named `mminute-project-manager.json`
- Direct child directories that represent projects

The app should make the user's data obvious, portable, editable outside the app if necessary, and never obfuscated.

## 2. Product Scope For V1

V1 includes:

- Launch workflow for recent workspaces and selecting/creating a workspace.
- One active workspace at a time.
- Workspace data persisted to root-level JSON.
- Project directories as direct children of the workspace root.
- Hardcoded `ARCHIVE` and `ICEBOX` workspace directories for archived and iceboxed project folders.
- Per-project marker files for reconciliation.
- Kanban board with editable columns.
- Swimlanes from the first version.
- Icebox and Archive as special non-board views with editable labels.
- Project creation, editing, deletion, and folder opening.
- Drag/drop and keyboard-accessible movement.
- Native app menu integration with File and Help menu actions.
- Help menu item with keyboard navigation instructions.
- Simple fuzzy search across title, description, and tags.
- Live filesystem watching with debounced reconciliation prompts.
- Ignored directory management in a less-prominent workspace settings area.
- Date-only due dates.
- Project priority values: `P0`, `P1`, `P2`, `P3`, `P4`, or `null` when unset.
- Lightweight checklist items inside projects.
- Multiple blockers per project, limited to the same workspace.
- Warning on circular blockers, but allow the user to confirm.

V1 excludes:

- Git integration.
- Packaging and update distribution.
- Advanced/saved filters.
- Nested project directories.
- File management inside project folders beyond opening the folder.
- Subtasks as full board cards.

## 3. Existing Repository State

The repository is currently close to the `pnpm create tauri-app` scaffold:

- React 19, TypeScript, Vite.
- Tauri v2.
- `@tauri-apps/plugin-opener` already installed.
- Rust backend currently exposes only the generated `greet` command.
- No shadcn/ui, routing, state management, drag/drop, filesystem APIs, or app data model are implemented yet.

This gives us freedom to define a clean app structure early.

## 4. Architecture

### 4.1 Frontend Responsibilities

The React frontend owns:

- Application view state and navigation.
- Workspace launch screen.
- Kanban board rendering.
- Project create/detail views.
- Search UI.
- Icebox and Archive views.
- Responding to native menu events for view navigation and workspace actions.
- Help content with keyboard navigation instructions.
- Workspace settings, including ignored directories.
- Form validation and user confirmation flows.
- Drag/drop and keyboard movement interactions.
- Debounced save requests for high-frequency edits.

The frontend should not directly perform filesystem operations. It should call Tauri commands.

### 4.2 Rust/Tauri Responsibilities

The Tauri backend owns:

- Native app menu construction and menu event emission.
- Selecting directories through native dialogs.
- Reading and writing `mminute-project-manager.json`.
- Creating, renaming, deleting, and opening project directories.
- Writing and reading per-project marker files.
- Validating direct child project directories.
- Watching the workspace root for direct-child directory changes.
- Emitting debounced filesystem reconciliation events to the frontend.
- Managing recent workspace paths in app-local config.

Filesystem-changing operations should happen in Rust so behavior is consistent, testable, and not dependent on browser APIs.

### 4.3 Data Flow

1. App starts.
2. Frontend asks backend for recent workspaces.
3. User opens the default recent workspace or selects/creates another directory.
4. Backend loads or initializes `mminute-project-manager.json`.
5. Backend reconciles direct child directories against workspace data.
6. Frontend receives workspace data plus reconciliation warnings.
7. User edits data.
8. Frontend sends changes to backend through debounced save calls.
9. Backend writes the JSON file atomically.
10. Filesystem watcher emits reconciliation events when direct child directories change externally.

## 5. Persistence Design

### 5.1 Workspace Data File

File name:

```text
mminute-project-manager.json
```

Location:

```text
<workspace-root>/mminute-project-manager.json
```

The file should be visible, human-readable, pretty-printed JSON.

### 5.2 Project Marker File

Each project directory contains:

```text
<workspace-root>/<project-directory>/.mminute-project.json
```

For projects in system locations, the same marker file stays inside the project directory as it moves:

```text
<workspace-root>/ARCHIVE/<project-directory>/.mminute-project.json
<workspace-root>/ICEBOX/<project-directory>/.mminute-project.json
```

The marker file supports reconciliation if a user renames or moves a project directory manually.

Suggested content:

```json
{
  "schemaVersion": 1,
  "projectId": "project_...",
  "workspaceId": "workspace_..."
}
```

### 5.3 Atomic Writes

Backend saves should write to a temporary file in the workspace root, then rename it over `mminute-project-manager.json`. This reduces the risk of corrupting user data if the app exits during a write.

### 5.4 Schema Versioning

The root JSON file starts with:

```json
{
  "schemaVersion": 1
}
```

Backend load should route through a migration function even while only version 1 exists.

### 5.5 System Location Directories

Archive and Icebox have hardcoded directory names at the workspace root:

```text
<workspace-root>/ARCHIVE
<workspace-root>/ICEBOX
```

When a workspace directory is selected for the first time, backend load/create should ensure both directories exist. If either directory already exists, keep it and inspect its direct child folders during reconciliation.

These folder names are independent of the user-editable Icebox and Archive labels. Renaming those labels changes only app/UI labels, not the backing directory names.

`ARCHIVE` and `ICEBOX` are system directories, not projects. Root-level reconciliation must ignore those two directories so they are never flagged as unknown project directories.

## 6. Data Model

The exact implementation can evolve, but the first schema should resemble this shape.

```ts
type Priority = "P0" | "P1" | "P2" | "P3" | "P4";

type ColumnLocation = {
  id: string;
  label: string;
};

type SystemLocation = {
  id: "icebox" | "archive";
  role: "icebox" | "archive";
  label: string;
};

type Location =
  | (ColumnLocation & { kind: "column" })
  | (SystemLocation & { kind: "system" });

type Swimlane = {
  id: string;
  label: string;
  isDefault: boolean;
};

type ChecklistItem = {
  id: string;
  title: string;
  completed: boolean;
};

type Project = {
  id: string;
  title: string;
  description: string;
  directoryName: string;
  locationId: string;
  swimlaneId: string;
  order: number;
  priority: Priority | null;
  startDate: string | null; // YYYY-MM-DD when set
  endDate: string | null; // YYYY-MM-DD when set
  dueDate: string | null; // YYYY-MM-DD when set
  tags: string[];
  checklist: ChecklistItem[];
  blockerProjectIds: string[];
  createdAt: string;
  updatedAt: string;
};

type IgnoredProjectDirectory = {
  directoryName: string;
  markerProjectId?: string;
  ignoredAt: string;
};

type WorkspaceFileV1 = {
  schemaVersion: 1;
  workspaceId: string;
  workspaceName: string;
  columns: ColumnLocation[];
  systemLocations: SystemLocation[];
  swimlanes: Swimlane[];
  projects: Project[];
  ignoredProjectDirectories: IgnoredProjectDirectory[];
  updatedAt: string;
};
```

### 6.1 Default Workspace Data

New workspaces should initialize with:

- Four regular columns:
  - Backlog
  - To Do
  - In Progress
  - Complete
- Two system locations:
  - `icebox`, label `Icebox`
  - `archive`, label `Archive`
- One built-in default swimlane:
  - Stable id such as `default`
  - Empty label until the user assigns a name
  - Renameable label
  - Not deletable

### 6.2 Location Rules

- Regular columns are stored in the `columns` array.
- The order of the `columns` array is the board column order.
- Icebox and Archive are stored in `systemLocations`.
- System locations have stable ids and roles, but editable labels.
- System location roles map to hardcoded workspace directories:
  - `archive` maps to `<workspace-root>/ARCHIVE`
  - `icebox` maps to `<workspace-root>/ICEBOX`
- A project stores `locationId`, not a status label.
- At least one regular column must always exist.
- Columns can be renamed and reordered.
- Deleting a column requires the user to choose a destination column for projects currently in that column.

### 6.3 Swimlane Rules

- Every project resolves to a swimlane.
- The order of the `swimlanes` array is the swimlane order.
- If no swimlane is assigned, use the default swimlane.
- The default swimlane cannot be deleted.
- The default swimlane can be renamed.
- If the default swimlane has no user-assigned name, render its visible label as blank while retaining an accessible fallback label.
- Swimlanes can be added, deleted, and reordered.
- Deleting a non-default swimlane moves its projects to the default swimlane.
- Sorting applies within each swimlane, not across swimlanes.

### 6.4 Ordering Rules

Use array order for entities that are naturally stored as ordered lists:

- `columns[]` defines column order.
- `swimlanes[]` defines swimlane order.
- `project.checklist[]` defines checklist item order.

Do not add redundant `order` fields to columns, swimlanes, or checklist items unless a later requirement needs partial ordering or conflict resolution.

Projects still need stable manual ordering within a location and swimlane because `projects[]` is not itself grouped by board position.

For V1, keep one numeric `order` field per project and interpret it inside the current `(locationId, swimlaneId)` group. Moving a project to another column or swimlane assigns it an order in the destination group.

If future behavior requires preserving different manual orders per location/swimlane combination, add an order map in a later schema version.

## 7. Workspace Launch Flow

### 7.1 Recent Workspaces

On app launch:

- Show a launch screen.
- Load recent workspaces from app-local config.
- Auto-select the last used workspace in a dropdown.
- Provide actions:
  - Open selected workspace.
  - Choose another directory.
  - Create/open workspace from another directory.

If the selected directory contains `mminute-project-manager.json`, load it.

If the selected directory does not contain app data:

- Treat it as a new workspace root.
- Create initial workspace data.
- Scan direct child directories.
- Offer to import discovered subdirectories.

### 7.2 Recent Workspace Storage

Recent workspaces should not be stored in the workspace data file. Store them in app-local configuration via the Tauri backend.

Suggested fields:

```ts
type RecentWorkspace = {
  path: string;
  label: string;
  lastOpenedAt: string;
};
```

Keep only the last few entries, for example 5.

## 8. Reconciliation

### 8.1 Reconciliation Inputs

Compare:

- Projects in `mminute-project-manager.json`
- Direct child directories in the workspace root
- Direct child directories in `<workspace-root>/ARCHIVE`
- Direct child directories in `<workspace-root>/ICEBOX`
- `.mminute-project.json` files inside project directories
- Ignored directory records

Board projects are represented by direct child directories in the workspace root, except for hardcoded system directories `ARCHIVE` and `ICEBOX`. Archived and iceboxed projects are represented by direct child directories inside those respective system directories.

Nested directories deeper than those project directory positions should not be treated as projects.

### 8.2 Missing Project Directory

If a project record points to a directory that no longer exists:

- Do not delete the project record automatically.
- Mark the project as having a missing directory.
- Offer actions:
  - Locate directory.
  - Recreate directory.
  - Keep missing for now.
  - Delete project record.

### 8.3 Unknown Directory

If a direct child directory exists but is not in project records or ignored directories:

- Flag it when opening the workspace.
- Also flag it during live filesystem watching.
- Ask whether to import it.

Root-level unknown directory detection must ignore `ARCHIVE` and `ICEBOX`.

If an unknown direct child directory exists inside `ARCHIVE` or `ICEBOX`:

- Flag it when opening the workspace.
- Also flag it during live filesystem watching.
- Ask whether to import it into the corresponding system location.

Import defaults:

- Title from directory name.
- Location: Backlog or first available regular column if Backlog was renamed/deleted.
- Swimlane: default swimlane.
- Description: empty.
- Due date: `null`.
- Priority: `null`.
- Tags: empty.
- Checklist: empty.

### 8.4 Ignored Directories

If the user removes a project from app records but leaves the directory on disk:

- Add that directory to `ignoredProjectDirectories`.
- Suppress repeated import prompts.

Workspace settings should include a less-prominent ignored directories view with actions:

- Import/unignore.
- Delete from disk, with confirmation.
- Continue ignoring.

### 8.5 Renamed Directories

If a known project marker appears under a different direct child directory:

- Treat this as a likely external rename.
- Prompt the user to update the project's `directoryName`.
- Do not silently modify app data without user confirmation.

This applies to project directories at the workspace root and to direct child project directories inside `ARCHIVE` and `ICEBOX`.

## 9. Filesystem Watching

V1 includes live filesystem watching.

Backend should:

- Watch the workspace root.
- Focus reconciliation on direct child directory create/delete/rename events.
- Ignore nested file changes inside project directories for V1.
- Debounce event bursts.
- Avoid repeatedly prompting for the same unresolved reconciliation issue.
- Ignore events caused by the app's own atomic writes and marker writes where practical.

The watcher should emit high-level reconciliation summaries, not raw filesystem events.

Example frontend event payload:

```ts
type ReconciliationEvent = {
  unknownDirectories: string[];
  missingProjectDirectoryIds: string[];
  renamedDirectoryCandidates: Array<{
    projectId: string;
    oldDirectoryName: string;
    newDirectoryName: string;
  }>;
};
```

## 10. Project Workflows

### 10.1 Create Project

Create project uses a dedicated view aligned with the project detail editor.

Required:

- Project title.

Optional:

- Description.
- Due date.
- Priority.
- Tags.
- Checklist.
- Swimlane.

On create:

- Sanitize title into a valid direct child directory name.
- If a directory with that name exists, require a different name or explicit import flow.
- Create the directory.
- Create `.mminute-project.json`.
- Add project record.
- Place project in the Backlog column if available, otherwise the first regular column.
- Save workspace data.

### 10.2 Edit Project

Project detail view supports editing:

- Title.
- Description.
- Due date.
- Priority.
- Tags.
- Checklist.
- Blockers.
- Swimlane.
- Location.

If the user renames the project title:

- Update app title.
- Ask whether to rename the underlying directory.
- If yes, perform a safe directory rename through the backend.
- If no, leave `directoryName` unchanged.

### 10.3 Delete Project

Deleting a project should always require confirmation.

Offer choices:

- Remove from app only and keep directory. This adds the directory to ignored directories.
- Delete from app and delete directory from disk.
- Cancel.

### 10.4 Open Project Folder

Use Tauri's cross-platform opener.

UI label should be general, such as `Open Folder`, rather than macOS-specific `Open in Finder`.

## 11. Board, Icebox, And Archive UI

### 11.1 Top Navigation

Use top navigation for:

- Board.
- Search.
- Icebox.
- Archive.
- Workspace/settings.

Use the native app menu bar for application-level commands:

- File:
  - Open Workspace / Change Workspace.
- Help:
  - Keyboard Navigation.

The File menu item should let the user open or change the active workspace using the same native directory picker and workspace load flow as the launch screen. When a workspace is already open, choosing another directory closes the current workspace in app state and opens the selected workspace as the new active workspace.

The Help menu item should open the keyboard navigation instructions inside the app. These instructions should cover common keyboard-accessible workflows, especially movement actions that parallel drag/drop:

- Moving cards across columns.
- Moving cards within a column/swimlane.
- Moving cards between swimlanes.
- Moving cards to Icebox or Archive.
- Reordering columns.
- Reordering swimlanes.

### 11.2 Board

The board shows:

- Regular columns only.
- Swimlanes as horizontal sections.
- Project summary cards inside `(column, swimlane)` intersections.

Project cards show compact summary information:

- Title.
- Priority if set.
- Due date if set.
- Tags.
- Blocked indicator.
- Checklist progress.

Opening a card navigates to the project detail view. The detail view has a back button to return to the board.

### 11.3 Icebox And Archive

Icebox and Archive are separate views.

They use the same card presentation style as the primary board. Cards open the same project detail view.

Projects in Icebox and Archive retain swimlane and order context. Users move projects into or out of Icebox and Archive from the project detail Location control, not from direct list-card actions in the Icebox or Archive views.

Moving a project into Icebox or Archive should move the corresponding project directory into the hardcoded `ICEBOX` or `ARCHIVE` directory. Moving a project out of Icebox or Archive and back to a board column should move the project directory back to the workspace root.

If the destination already contains a directory with the same name, block the move and ask the user to rename the project directory before trying again. Do not auto-rename or overwrite.

## 12. Movement And Accessibility

### 12.1 Pointer Drag/Drop

Support drag/drop for:

- Moving cards between columns.
- Moving cards between swimlanes.
- Reordering cards within a column/swimlane.
- Reordering columns.
- Reordering swimlanes.

### 12.2 Keyboard Movement

Support keyboard-accessible movement controls from V1.

At minimum:

- Focusable project cards.
- Move card left/right across columns.
- Move card up/down within the current column/swimlane.
- Move card between swimlanes.
- Reorder columns and swimlanes through accessible controls or command menus.
- Link or menu access to keyboard navigation instructions from the Help menu.

Implementation should prefer an established drag/drop library with keyboard support, such as `@dnd-kit`.

## 13. Search

V1 search is simple:

- Single search input.
- Fuzzy match across project title, description, and tags.
- Results use the same project summary card style.
- Opening a result navigates to project detail.

No advanced filters or saved filters in V1.

## 14. Blockers

Rules:

- A project can have multiple blockers.
- Blockers must be projects in the same workspace.
- Direct and transitive circular blocker chains should trigger a warning.
- The warning should explain the cycle and allow the user to confirm anyway.
- No app logic should assume blocker relationships are acyclic.

## 15. Save Behavior

Changes should be persisted immediately from the user's perspective.

Use debounced saves for:

- Drag/reorder changes.
- Text entry.
- Repeated form edits.

Use direct saves for:

- Project creation.
- Project deletion.
- Directory rename.
- Import/unignore actions.
- Column or swimlane deletion.

The UI should expose save status:

- Saved.
- Saving.
- Save failed.

On save failure, keep the user's in-memory edits and present recovery options.

## 16. Proposed Frontend Structure

```text
src/
  App.tsx
  main.tsx
  app/
    AppShell.tsx
    navigation.ts
  components/
    ui/
    kanban/
    project/
    workspace/
  features/
    board/
    search/
    workspace/
    projects/
  lib/
    api.ts
    ids.ts
    dates.ts
    fuzzySearch.ts
    ordering.ts
  state/
    workspaceStore.ts
  types/
    workspace.ts
```

State management can start with React context plus reducer. If interactions become cumbersome, introduce a small store such as Zustand. Avoid adding heavier state machinery until needed.

## 17. Proposed Rust Structure

```text
src-tauri/src/
  lib.rs
  commands/
    mod.rs
    workspace.rs
    project_dirs.rs
    recent_workspaces.rs
  domain/
    mod.rs
    workspace_file.rs
    reconciliation.rs
    sanitize.rs
  fs/
    mod.rs
    atomic_write.rs
    watcher.rs
```

Useful Rust crates to evaluate:

- `notify` for filesystem watching.
- `uuid` for ids.
- `chrono` or `time` for timestamps.
- Tauri dialog plugin for directory picking if not already available.

## 18. Tauri Command Surface

Initial command candidates:

```ts
get_recent_workspaces(): Promise<RecentWorkspace[]>
choose_workspace_directory(): Promise<string | null>
open_workspace(path: string): Promise<OpenWorkspaceResult>
save_workspace(workspace: WorkspaceFileV1): Promise<void>
create_project(input: CreateProjectInput): Promise<Project>
rename_project_directory(projectId: string, newDirectoryName: string): Promise<Project>
move_project_location(input: MoveProjectLocationInput): Promise<Project>
delete_project(input: DeleteProjectInput): Promise<void>
open_project_folder(projectId: string): Promise<void>
import_directory(directoryName: string): Promise<Project>
ignore_directory(directoryName: string): Promise<void>
unignore_directory(directoryName: string): Promise<void>
delete_ignored_directory(directoryName: string): Promise<void>
start_workspace_watcher(path: string): Promise<void>
stop_workspace_watcher(): Promise<void>
```

Prefer command payloads that use structured input objects instead of long parameter lists.

Native menu events should be emitted to the frontend for commands owned by React state:

```ts
type AppMenuEvent =
  | { id: "file.openWorkspace" }
  | { id: "help.keyboardNavigation" };
```

React should handle these events by opening/changing workspaces or navigating to the keyboard navigation help view. Rust should avoid directly mutating frontend navigation state.

## 19. UI Components And Libraries

Recommended dependencies:

- shadcn/ui foundation.
- Tailwind CSS if following standard shadcn setup.
- `@dnd-kit/core`, `@dnd-kit/sortable`, and related packages for drag/drop and keyboard support.
- A small fuzzy search package such as `fuse.js`, or a simple in-house scorer for V1.

The UI should feel like a desktop productivity tool:

- Dense but readable.
- Clear top navigation.
- Consistent cards and editor views.
- Explicit confirmation dialogs for destructive or filesystem-touching actions.
- No marketing landing page.

## 20. Testing Strategy

### 20.1 TypeScript Unit Tests

Add focused tests for:

- Ordering helpers.
- Fuzzy search.
- Blocker cycle detection.
- Reducer/state transitions if using a reducer.
- Data model defaults.

### 20.2 Rust Unit Tests

Add focused tests for:

- Directory name sanitization.
- Workspace JSON migration/load.
- Reconciliation.
- Unknown directory detection.
- Missing directory detection.
- Marker-based rename detection.
- Ignored directory suppression.

### 20.3 Manual App Verification

Before considering V1 complete, manually verify:

- New workspace creation.
- Opening existing workspace.
- Recent workspace dropdown.
- Importing unknown directories.
- Creating a project creates directory and marker.
- Renaming project with and without directory rename.
- Deleting app record while preserving directory.
- Deleting app record and directory.
- Ignored directory management.
- Live watcher prompts on external directory create/delete/rename.
- Moving cards by drag/drop.
- Moving cards by keyboard.
- Reordering columns and swimlanes.
- Moving projects into and out of Icebox and Archive from project detail.
- Search results.
- Save failure display if simulated.

## 21. Implementation Task Breakdown

### Phase 1 - Project Foundation

- Install and configure shadcn/ui and styling foundation.
- Add initial app shell with top navigation.
- Replace generated Tauri demo UI.
- Define shared TypeScript workspace types.
- Add initial Rust domain modules.

### Phase 2 - Workspace Open/Create

- Add native directory selection.
- Implement recent workspace storage.
- Implement workspace file load/create/save.
- Ensure hardcoded `ARCHIVE` and `ICEBOX` system directories exist for first-time workspace opens.
- Add schema version and migration shell.
- Build launch screen with recent workspace dropdown.
- Add native File menu item for Open Workspace / Change Workspace.

### Phase 3 - Reconciliation And Directories

- Implement directory sanitization.
- Implement project marker read/write.
- Implement workspace reconciliation.
- Add unknown directory import prompts.
- Ignore hardcoded `ARCHIVE` and `ICEBOX` directories during root-level unknown directory detection.
- Reconcile direct child project folders inside `ARCHIVE` and `ICEBOX`.
- Prompt to import unknown direct child folders found inside `ARCHIVE` and `ICEBOX`.
- Add ignored directory records and settings view.
- Add missing directory handling.

### Phase 4 - Core Project CRUD

- Build project create/detail view.
- Create project directories and marker files.
- Edit project fields.
- Rename project with optional directory rename.
- Delete project with user choice.
- Open project folder cross-platform.

### Phase 5 - Board And Swimlanes

- Render board columns and swimlanes.
- Render summary cards.
- Add column add/rename/delete/reorder.
- Add swimlane add/rename/delete/reorder.
- Preserve project order within location/swimlane groups.

### Phase 6 - Movement

- Add drag/drop card movement.
- Add drag/drop column and swimlane reordering.
- Add keyboard-accessible movement controls.
- Add keyboard navigation instructions opened from the native Help menu.
- Support changing project Location in project detail, including Icebox and Archive.
- Move project directories between workspace root, `ARCHIVE`, and `ICEBOX` when project location changes between board and system locations.
- Block system-location directory moves when the destination directory name conflicts and ask the user to rename.

### Phase 7 - Icebox, Archive, Search

- Build Icebox view.
- Build Archive view.
- Allow editable system labels.
- Build fuzzy search view.
- Reuse project summary cards and detail navigation.

### Phase 8 - Filesystem Watcher

- Add backend watcher.
- Debounce events.
- Emit reconciliation summaries.
- Prompt user for external changes.
- Avoid repeated unresolved prompts.

### Phase 9 - Hardening

- Add save status and error handling.
- Add blocker cycle warning.
- Verify native File and Help menu behavior across macOS, Windows, and Linux.
- Add tests for core domain logic.
- Run app through manual verification checklist.
- Clean up generated scaffold assets and unused code.

## 22. Open Decisions Before Implementation

These are minor enough to decide during implementation unless product direction changes:

- Exact number of recent workspaces to retain. Recommendation: 5.
- Whether to use React context/reducer only or add Zustand once board interactions grow.
- Exact fuzzy matching implementation. Recommendation: start simple, use `fuse.js` if the in-house scorer feels weak.
- Whether project ids use UUIDs or app-prefixed ids. Recommendation: UUIDs in Rust or `crypto.randomUUID()` in the frontend, with Rust validating uniqueness.
- Exact visual layout of the board on small windows.
