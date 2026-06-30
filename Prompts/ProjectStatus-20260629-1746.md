# Project Status - 2026-06-29 17:46

## Foundation & App Shell

- ❌ Use shadcn/ui styling foundation.
- ✅ Replace generated Tauri demo UI.
- ✅ App shell with top navigation.
- ✅ Shared TypeScript workspace types.
- ✅ Rust domain modules for workspace, sanitize, reconciliation, filesystem writes/watch.

## Workspace Launch & Persistence

- ✅ One active workspace at a time.
- ✅ Launch screen.
- ✅ Recent workspace loading/storage.
- ✅ Auto-select last recent workspace.
- ✅ Open selected recent workspace.
- ✅ Choose/open another directory.
- ✅ Treat selected directory as workspace root.
- ✅ Store workspace data at root as `mminute-project-manager.json`.
- ✅ Pretty JSON workspace persistence.
- ✅ Atomic workspace writes.
- ✅ Schema version field.
- ✅ Migration/normalization shell.
- ✅ Native File menu item for Open Workspace / Change Workspace.
- ✅ Ensure hardcoded `ARCHIVE` and `ICEBOX` directories exist on first workspace selection.

## Workspace Data Model

- ✅ Columns with ordered `columns[]`.
- ✅ System locations for Icebox and Archive.
- ✅ Editable Icebox/Archive labels.
- ✅ Swimlanes with ordered `swimlanes[]`.
- ✅ Default swimlane.
- ✅ Default swimlane cannot be deleted.
- ✅ Project stores `locationId`.
- ✅ Project stores `swimlaneId`.
- ✅ Project `priority` nullable.
- ✅ Project `dueDate` nullable date-only.
- ✅ Project `startDate` nullable date-only.
- ✅ Project `endDate` nullable date-only.
- ✅ Tags.
- ✅ Checklist items.
- ✅ Multiple blocker project ids.
- ✅ Project ordering within `(locationId, swimlaneId)`.

## Reconciliation & Directories

- ✅ Direct child folders represent projects.
- ✅ `ARCHIVE` and `ICEBOX` root directories are treated as hardcoded system directories, not projects.
- ✅ Root-level reconciliation ignores `ARCHIVE` and `ICEBOX`.
- ✅ Direct child folders of `ARCHIVE` are treated as archived projects.
- ✅ Direct child folders of `ICEBOX` are treated as iceboxed projects.
- ✅ Unknown direct child folders inside `ARCHIVE` are flagged for user confirmation.
- ✅ Unknown direct child folders inside `ICEBOX` are flagged for user confirmation.
- ✅ Nested directories are ignored.
- ✅ Project marker file `.mminute-project.json`.
- ✅ Project marker file remains with the project directory as it moves between workspace root, `ARCHIVE`, and `ICEBOX`.
- ✅ Unknown direct child directory detection.
- ✅ Unknown directory import prompt/action.
- ✅ Missing project directory detection.
- ✅ Recreate missing project directory.
- ✅ Delete missing project record.
- ❌ Locate moved missing directory manually.
- ✅ Ignored directory records.
- ✅ Ignored directory management in workspace settings.
- ✅ Unignore/import ignored directory.
- ✅ Delete ignored directory from disk with confirmation.
- ✅ Marker-based external rename candidate detection.
- ✅ User-confirmed record update for externally renamed project folders.

## Filesystem Watcher

- ✅ Backend workspace root watcher.
- ✅ Debounced watcher events.
- ✅ Emits reconciliation summaries.
- ✅ Frontend responds to watcher reconciliation events.
- ✅ Unknown folders are flagged live.
- ✅ Missing project folders are flagged live.
- ✅ Renamed directory candidates are flagged live.
- ✅ Nested project-folder file changes are not treated as projects.

## Project CRUD

- ✅ Dedicated create project view.
- ✅ Required title validation.
- ✅ Optional description.
- ✅ Optional start date.
- ✅ Optional end date.
- ✅ Optional due date.
- ✅ Optional priority.
- ✅ Optional tags.
- ❌ Checklist entry during project creation.
- ❌ Swimlane selection during project creation.
- ✅ Create project directory.
- ✅ Create project marker file.
- ✅ Add project record.
- ✅ Default create location to first board column.
- ✅ Project detail view.
- ✅ Edit title through modal.
- ✅ Ask whether to rename project directory.
- ✅ Safe backend project directory rename.
- ✅ Edit description, dates, priority, tags, checklist, blockers, swimlane, location.
- ✅ Delete project requires confirmation.
- ✅ Remove from app only and ignore directory.
- ✅ Delete app record and folder.
- ✅ Open Folder action.
- ✅ Folder path shown with middle truncation and tooltip.

## Board & Swimlanes

- ✅ Render regular board columns only.
- ✅ Render swimlanes as board rows.
- ✅ Render project summary cards.
- ✅ Cards show title, priority, due date, tags, blocked indicator, checklist progress.
- ✅ Add column.
- ✅ Rename column.
- ✅ Delete column with destination column.
- ✅ Reorder columns.
- ✅ Add swimlane.
- ✅ Rename swimlane.
- ✅ Delete non-default swimlane into default swimlane.
- ✅ Reorder swimlanes.
- ✅ Preserve project order within location/swimlane groups.
- ✅ Auto-set `startDate` when moving from first column to later column.
- ✅ Auto-set `endDate` when moving into last column.

## Movement & Accessibility

- ✅ Pointer drag cards between columns.
- ✅ Pointer drag cards between swimlanes.
- ✅ Pointer reorder cards within a cell.
- ✅ Pointer reorder columns.
- ✅ Pointer reorder swimlanes.
- ✅ Keyboard focusable project cards.
- ✅ Keyboard move cards left/right.
- ✅ Keyboard move cards up/down.
- ✅ Keyboard move cards between swimlanes.
- ✅ Accessible button controls for column reordering.
- ✅ Accessible button controls for swimlane reordering.
- ✅ Help menu opens keyboard navigation instructions.
- ❌ Uses custom pointer implementation instead of `@dnd-kit`.

## Icebox, Archive, Search

- ✅ Icebox view.
- ✅ Archive view.
- ✅ Icebox/Archive cards reuse board card presentation.
- ✅ Cards open project detail view.
- ✅ Projects move into/out of Icebox/Archive from project detail Location control.
- ✅ Moving a project into Icebox moves its directory into `<workspace-root>/ICEBOX`.
- ✅ Moving a project into Archive moves its directory into `<workspace-root>/ARCHIVE`.
- ✅ Moving a project out of Icebox/Archive moves its directory back to the workspace root.
- ✅ Destination directory conflicts block the move and ask the user to rename.
- ✅ Editable Icebox/Archive labels.
- ✅ Top nav reflects edited Icebox/Archive labels.
- ✅ Search view.
- ✅ Single search input.
- ✅ Fuzzy-ish match across title, description, and tags.
- ✅ Search results reuse project cards.
- ✅ Opening search result returns back to search with prior query.

## Blockers

- ✅ Multiple blockers.
- ✅ Blockers limited to same workspace.
- ✅ Multiselect combobox UI.
- ✅ Direct/transitive circular blocker detection.
- ✅ Circular blocker warning banner.
- ✅ Circular blockers are allowed.
- ✅ App logic does not assume acyclic blockers.
- ✅ Current product decision: no explicit confirmation buttons.

## Save Behavior & Error Handling

- ✅ Debounced project detail autosave for repeated field edits.
- ✅ Debounced board movement/reorder saves.
- ✅ Direct saves for project creation.
- ✅ Direct saves for project deletion.
- ✅ Direct saves for directory rename.
- ✅ Direct saves for import/unignore/delete ignored directory.
- ✅ Direct saves for column/swimlane deletion.
- ✅ Board save status.
- ✅ Board save failure retry.
- ❌ Project detail autosave retry/recovery beyond status text.
- ❌ Global save failure recovery pattern.

## Native Menus & Help

- ✅ Native menu construction.
- ✅ Preserve default native menu items.
- ✅ File -> Open Workspace.
- ✅ Help -> Keyboard Navigation.
- ✅ React handles native menu events.
- ✅ In-app Help navigation removed from primary top nav.
- ✅ Help content covers keyboard movement actions.

## Testing & Verification

- ❌ TypeScript unit test setup.
- ❌ Ordering helper tests.
- ❌ Fuzzy search tests.
- ❌ Blocker cycle detection tests.
- ❌ Reducer/state transition tests.
- ❌ Data model default tests.
- ✅ Rust sanitize tests.
- ❌ Rust workspace migration/load tests.
- ✅ Rust reconciliation tests.
- ✅ Rust unknown directory detection tests.
- ✅ Rust missing directory detection tests.
- ✅ Rust marker rename detection tests.
- ✅ Rust ignored directory suppression tests.
- ❌ Full manual verification checklist formally completed.
- ❌ Cross-platform menu verification beyond current development platform.

## Cleanup & Out-of-Scope

- ✅ Removed generated scaffold branding/assets.
- ✅ Git integration skipped.
- ✅ Packaging/update distribution skipped.
- ✅ Advanced/saved filters skipped.
- ✅ Nested project directories skipped.
- ✅ File management inside project folders skipped beyond Open Folder.
- ✅ Subtasks as full board cards skipped.
