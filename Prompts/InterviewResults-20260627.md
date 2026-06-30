# Interview Results - 2026-06-27

This document captures the product decisions made during the initial requirements interview for the Mminute project management desktop application.

## Workspace Model

- The app supports one open workspace at a time.
- A workspace corresponds to a user-selected directory.
- The selected directory itself is the workspace root.
- Opening a different directory opens a different workspace.
- App data for a workspace is stored inside that workspace directory.
- On launch, the app should show recent workspaces.
- The last used workspace should be auto-selected in a dropdown.
- Users should be able to open the selected recent workspace.
- Users should be able to choose another directory.
- Users should be able to create/open a workspace from a different directory.
- If the selected directory already contains app data, the app should open it.
- If the selected directory has no app data, the app should treat it as a new workspace.
- If a new workspace directory already contains subdirectories, the app should offer to import them.
- Recent workspace data is app-level data, not workspace-level data.

## Workspace Data File

- The workspace data file should live at the workspace root.
- The data file should be visible rather than a dotfile.
- The recommended file name is `mminute-project-manager.json`.
- The file should use a versioned schema from the start.
- The JSON should remain human-readable, portable, and owned by the user.

## Project Directories

- Projects are represented by direct child directories of the workspace root only.
- Nested folders inside project directories are not separate projects.
- Creating a project should create a corresponding direct child directory.
- Directory names should be sanitized before creation.
- Renaming a project should not automatically rename the directory.
- When a user renames a project, the app should ask whether they also want to rename the directory.
- Users should never be surprised by filesystem changes that are not strictly scoped within app data.
- Opening a project directory should be cross-platform, using language like `Open Folder` rather than macOS-specific `Open in Finder`.

## Project Marker Files

- Each project directory should contain a marker file for reconciliation.
- The marker file can be named `.mminute-project.json`.
- The marker should include the project id and workspace id.
- The root workspace JSON remains the source of truth.
- Marker files are used to safely detect external directory renames or moves.

## Reconciliation

- The app should reconcile workspace data against direct child directories.
- Reconciliation should run when opening a workspace.
- Reconciliation should also happen through live filesystem watching in V1.
- If a project directory is missing, the app should not delete the project record automatically.
- Missing project directories should be flagged to the user.
- Users should be offered ways to locate, recreate, keep missing, or delete the project record.
- If an unknown direct child directory exists, the app should flag it and ask whether it should be imported.
- Unknown directories should not silently become projects.
- Imported projects should default to:
  - Title from directory name.
  - Backlog or first available regular column.
  - Default swimlane.
  - Empty description.
  - No due date.
  - No priority.
  - No tags.
  - Empty checklist.
- If a user removes a project from the app while leaving the directory on disk, the app should suppress repeated reconciliation prompts for that directory.
- Suppressed directories should be tracked as ignored directories.
- There should be a less-prominent settings area where users can view ignored directories.
- From ignored directory management, users should be able to unignore/import or fully delete ignored directories later.

## Filesystem Watching

- V1 should include live filesystem watching.
- Watching should focus on direct child directory create/delete/rename events.
- The app should debounce filesystem events.
- The app should avoid repeatedly prompting about the same unresolved issue.
- Nested file changes inside project folders are not core V1 behavior.

## Kanban Columns And Locations

- The default board should start with four regular columns:
  - Backlog
  - To Do
  - In Progress
  - Complete
- Default columns are not protected system states.
- Regular columns should be renameable.
- Regular columns should be reorderable.
- Users should be able to add columns.
- Users should be able to delete columns.
- The app must always have at least one regular board column.
- If deleting a column, the user should choose where to move projects currently in that column.
- Icebox and Archive are special non-board locations.
- Icebox and Archive should have stable hard-coded ids, such as `icebox` and `archive`.
- Icebox and Archive should have user-editable labels.
- A `kind` or equivalent field should distinguish regular board columns from system locations.
- Regular columns appear on the board.
- System locations do not appear as board columns and do not count toward the minimum one-column rule.
- Projects in Icebox and Archive should preserve swimlane and ordering context.

## Swimlanes

- Swimlanes should be included in the initial version.
- Every project should resolve to a swimlane.
- There should be a built-in default swimlane.
- If a project has not been assigned a swimlane, it should appear in the default swimlane.
- If no other swimlanes exist, projects should be contained in the default swimlane.
- The default swimlane should not be deletable.
- Users should be able to rename the default swimlane.
- If the user has not named the default swimlane, its visible label should be blank.
- Users should be able to add, delete, and reorder other swimlanes.
- If a non-default swimlane is deleted, its projects should move to the default swimlane.
- Users should be able to move projects between swimlanes.
- Swimlane assignments should persist.

## Project Fields

- A project must have a title.
- A project can have a description.
- A project can have a date-only due date.
- A project can have priority `P0`, `P1`, `P2`, `P3`, or `P4`.
- Priority should be optional; projects can have no priority set.
- A project can have tags/labels.
- A project can have lightweight checklist items.
- Checklist items are scoped inside a project.
- Checklist items do not become full projects/cards in V1.
- A project can be blocked by multiple other projects.
- Blockers must be projects in the same workspace.
- The app should warn users if they create a circular blocker relationship.
- Circular blocker relationships should be allowed after warning.
- No app logic should assume blocker relationships are acyclic.

## Project Creation And Detail Views

- Project creation should use a dedicated view.
- The creation view can be the same general editor experience as the project detail view.
- Opening a project should display it in its own view.
- Users should be able to edit project details in the project view.
- The project detail view should have a back button to return to the Kanban board.
- Project cards on the board should be compact summaries.
- Summary cards should show fields like title, priority, due date, tags, blocked indicator, and checklist progress.

## Project Deletion

- Destructive changes should always require confirmation.
- Deleting a project should offer options.
- Users should be able to remove the project from app records while keeping the directory on disk.
- Users should be able to delete both the app record and the directory.
- Removing only the app record should add the directory to ignored directories so reconciliation does not repeatedly ask to import it.
- The user should always feel they have clear control.

## Board Interaction

- Users should be able to view and interact with the Kanban board.
- Users should be able to move project cards between columns.
- Users should be able to move project cards between swimlanes.
- Users should be able to reorder cards within a column/swimlane.
- Users should be able to reorder columns.
- Users should be able to reorder swimlanes.
- Drag/drop should be supported.
- Keyboard-accessible movement controls should also be supported in V1.
- Sorting, when implemented, should sort cards within swimlanes only rather than across swimlanes.

## Icebox And Archive Views

- Icebox and Archive should be separate views.
- They should use the same project card presentation as the primary board.
- Cards in these views should open the same project detail view.
- Projects can be moved back from these views into regular board columns.

## Search

- V1 search should be simple.
- Users should enter a search term.
- Search should fuzzy match project title, description, and tags.
- Advanced filters and saved filters are out of scope for V1.

## Navigation And UI Structure

- The initial app should use top navigation.
- Primary navigation areas should include the board, search, Icebox, Archive, and workspace/settings.
- Ignored directory management can live in a less-visible workspace settings area.
- The app should feel like a desktop productivity tool, not a marketing site.

## Save Behavior

- Changes should be persisted immediately from the user's perspective.
- Frequent operations should be debounced.
- Drag/reorder changes should be debounced.
- User text entry should be debounced.
- Important filesystem operations should save directly.
- The app should expose save status and error handling.

## Git And Packaging

- V1 should skip Git integration entirely.
- Packaging and app update distribution are not part of the initial implementation focus.
- The first priority is getting the app working locally.

## Desired Plan Format

- The implementation plan should be written as an engineering design document.
- It should include architecture, data model, and task breakdown.
- Later, the plan may be broken down into logical increments to support learning how Tauri works.
