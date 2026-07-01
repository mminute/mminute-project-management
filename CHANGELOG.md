# Changelog

## v1.1.0

- Added swimlane selection during project creation so new projects can be placed directly into the intended board lane.
- Added a Default/Compact board density control for project cards, with compact cards using tighter spacing and one-line title/description truncation.
- Added sticky Kanban column headers for long boards.
- Added Escape-to-cancel behavior for project, column, and swimlane drag-and-drop.
- Improved board card layout with safer wrapping for long titles/descriptions and single-line compact metadata/tag display.
- Updated board priority display by hiding empty priority values, removing P0 from priority options, and color-coding P1-P4 priority pills.
- Polished board controls by moving density controls to the right side, hiding routine board save status text, and keeping swimlane action buttons contained within the swimlane column.

## v1.0

- Added local-first workspace management where each workspace is a user-selected directory with app data stored in `mminute-project-manager.json` at the workspace root.
- Added recent workspace launch flow, native workspace picker support, and File menu workspace switching.
- Added project directory management with direct child folders, per-project marker files, folder opening, safe title/directory rename handling, and delete options for keeping or removing folders.
- Added workspace reconciliation for unknown folders, missing project folders, ignored directories, and marker-based external folder renames.
- Added live filesystem watching with debounced reconciliation updates.
- Added a Kanban board with editable/reorderable columns, editable/reorderable swimlanes, a built-in default swimlane, and project cards grouped by column and swimlane.
- Added pointer drag-and-drop and keyboard-accessible movement for cards, columns, and swimlanes.
- Added automatic start/end date updates when cards move out of the first board column or into the last board column.
- Added project create and detail views with editable title, description, dates, priority, tags, checklist items, blockers, location, and swimlane.
- Added Icebox and Archive views with editable labels and project movement through the project detail Location control.
- Added fuzzy search across project title, description, and tags with detail navigation that preserves search context.
- Added multiple blockers per project, same-workspace blocker selection, and circular blocker warning display.
- Added native Help menu access to keyboard navigation instructions.
- Added debounced save behavior for frequent edits and board movements, plus board save failure retry handling.
