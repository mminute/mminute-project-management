import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  deleteProject,
  moveProjectLocation,
  renameProjectDirectory,
  saveWorkspace,
  type RenamedDirectoryCandidate,
} from "../../lib/api";
import {
  type ChecklistItem,
  type Priority,
  type Project,
  type WorkspaceFileV1,
} from "../../types/workspace";

const priorityOptions: Priority[] = ["P1", "P2", "P3", "P4"];

type ProjectDetailViewProps = {
  onBack: () => void;
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onMissingProjectDirectoryIdsChanged: (projectIds: string[]) => void;
  onRenamedDirectoryCandidatesChanged: (
    candidates: RenamedDirectoryCandidate[],
  ) => void;
  onProjectDeleted: (workspace: WorkspaceFileV1) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  project: Project;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function ProjectDetailView({
  onBack,
  onDiscoveredDirectoriesChanged,
  onMissingProjectDirectoryIdsChanged,
  onRenamedDirectoryCandidatesChanged,
  onProjectDeleted,
  onWorkspaceChanged,
  project,
  workspace,
  workspacePath,
}: ProjectDetailViewProps) {
  const [description, setDescription] = useState(project.description);
  const [startDate, setStartDate] = useState(project.startDate ?? "");
  const [endDate, setEndDate] = useState(project.endDate ?? "");
  const [dueDate, setDueDate] = useState(project.dueDate ?? "");
  const [priority, setPriority] = useState<Priority | "">(
    project.priority ?? "",
  );
  const [locationId, setLocationId] = useState(project.locationId);
  const [swimlaneId, setSwimlaneId] = useState(project.swimlaneId);
  const [tags, setTags] = useState(project.tags.join(", "));
  const [checklist, setChecklist] = useState<ChecklistItem[]>(
    project.checklist,
  );
  const [newChecklistTitle, setNewChecklistTitle] = useState("");
  const [draggedChecklistItemId, setDraggedChecklistItemId] = useState<
    string | null
  >(null);
  const [dragOverChecklistItemId, setDragOverChecklistItemId] = useState<
    string | null
  >(null);
  const [blockerProjectIds, setBlockerProjectIds] = useState<string[]>(
    project.blockerProjectIds,
  );
  const [blockerComboboxOpen, setBlockerComboboxOpen] = useState(false);
  const [blockerFilter, setBlockerFilter] = useState("");
  const blockerComboboxRef = useRef<HTMLDivElement | null>(null);
  const checklistEditorRef = useRef<HTMLUListElement | null>(null);
  const autosaveReadyRef = useRef(false);
  const [status, setStatus] = useState("Project loaded.");
  const [titleModalOpen, setTitleModalOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState(project.title);
  const [isDeletePanelOpen, setIsDeletePanelOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isTitleSaving, setIsTitleSaving] = useState(false);
  const projectFolderPath = getProjectFolderPath(workspacePath, workspace, project);

  useEffect(() => {
    function handleDocumentPointerDown(event: globalThis.PointerEvent) {
      if (
        blockerComboboxRef.current &&
        !blockerComboboxRef.current.contains(event.target as Node)
      ) {
        setBlockerComboboxOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleDocumentPointerDown);

    return () => {
      document.removeEventListener("pointerdown", handleDocumentPointerDown);
    };
  }, []);

  useEffect(() => {
    function getChecklistItemIdAtPointer(event: globalThis.PointerEvent) {
      const pointerElement = document.elementFromPoint(
        event.clientX,
        event.clientY,
      );
      const checklistItemElement = pointerElement?.closest(
        "[data-checklist-item-id]",
      );

      if (
        checklistItemElement instanceof HTMLElement &&
        checklistEditorRef.current?.contains(checklistItemElement)
      ) {
        return checklistItemElement.dataset.checklistItemId ?? null;
      }

      return null;
    }

    function handleDocumentPointerMove(event: globalThis.PointerEvent) {
      if (!draggedChecklistItemId) {
        return;
      }

      const targetItemId = getChecklistItemIdAtPointer(event);
      setDragOverChecklistItemId(targetItemId);
    }

    function handleDocumentPointerUp(event: globalThis.PointerEvent) {
      if (!draggedChecklistItemId) {
        return;
      }

      const targetItemId = getChecklistItemIdAtPointer(event);

      if (targetItemId && targetItemId !== draggedChecklistItemId) {
        setChecklist((currentChecklist) =>
          reorderChecklistItems(
            currentChecklist,
            draggedChecklistItemId,
            targetItemId,
          ),
        );
        setStatus("Checklist reordered. Autosave pending...");
      }

      if (!targetItemId || targetItemId === draggedChecklistItemId) {
        setDraggedChecklistItemId(null);
        setDragOverChecklistItemId(null);
        return;
      }

      setDraggedChecklistItemId(null);
      setDragOverChecklistItemId(null);
    }

    document.addEventListener("pointermove", handleDocumentPointerMove);
    document.addEventListener("pointerup", handleDocumentPointerUp);

    return () => {
      document.removeEventListener("pointermove", handleDocumentPointerMove);
      document.removeEventListener("pointerup", handleDocumentPointerUp);
    };
  }, [draggedChecklistItemId]);

  useEffect(() => {
    if (!autosaveReadyRef.current) {
      autosaveReadyRef.current = true;
      return;
    }

    const autosaveTimer = window.setTimeout(async () => {
      const updatedWorkspace = buildUpdatedWorkspace();

      setStatus("Autosaving changes...");

      try {
        await saveWorkspace(workspacePath, updatedWorkspace);
        onWorkspaceChanged(updatedWorkspace);
        setStatus("Changes saved.");
      } catch (error) {
        setStatus(
          error instanceof Error ? error.message : "Unable to autosave changes.",
        );
      }
    }, 700);

    return () => window.clearTimeout(autosaveTimer);
  }, [
    description,
    startDate,
    endDate,
    dueDate,
    priority,
    swimlaneId,
    tags,
    checklist,
    blockerProjectIds,
  ]);

  function buildUpdatedWorkspace(overrides: Partial<Project> = {}) {
    return {
      ...workspace,
      projects: workspace.projects.map((workspaceProject) =>
        workspaceProject.id === project.id
          ? {
              ...workspaceProject,
              title: overrides.title ?? workspaceProject.title,
              description,
              startDate: startDate || null,
              endDate: endDate || null,
              dueDate: dueDate || null,
              priority: priority || null,
              locationId: overrides.locationId ?? locationId,
              swimlaneId: overrides.swimlaneId ?? swimlaneId,
              tags: parseTags(tags),
              checklist,
              blockerProjectIds,
              updatedAt: new Date().toISOString(),
            }
          : workspaceProject,
      ),
      updatedAt: new Date().toISOString(),
    };
  }

  function handleTitleModalOpened() {
    setDraftTitle(project.title);
    setTitleModalOpen(true);
  }

  async function handleTitleChanged(renameDirectory: boolean) {
    const nextTitle = draftTitle.trim();
    if (!nextTitle) {
      setStatus("Project title is required.");
      return;
    }

    if (nextTitle === project.title) {
      setTitleModalOpen(false);
      setStatus("Project title unchanged.");
      return;
    }

    setIsTitleSaving(true);
    setStatus(
      renameDirectory
        ? "Changing title and renaming folder..."
        : "Changing title...",
    );

    const updatedWorkspace = buildUpdatedWorkspace({ title: nextTitle });

    try {
      await saveWorkspace(workspacePath, updatedWorkspace);
      onWorkspaceChanged(updatedWorkspace);

      if (renameDirectory) {
        const result = await renameProjectDirectory(workspacePath, {
          projectId: project.id,
          newDirectoryName: nextTitle,
        });
        onWorkspaceChanged(result.workspace);
        onDiscoveredDirectoriesChanged(result.discoveredDirectories);
        onMissingProjectDirectoryIdsChanged(result.missingProjectDirectoryIds);
        onRenamedDirectoryCandidatesChanged(result.renamedDirectoryCandidates);
      }

      setTitleModalOpen(false);
      setStatus(
        renameDirectory
          ? "Project title and folder renamed."
          : "Project title changed. Folder left unchanged.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to change title.",
      );
    } finally {
      setIsTitleSaving(false);
    }
  }

  async function handleOpenFolder() {
    try {
      await revealItemInDir(projectFolderPath);
      setStatus("Project folder opened.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to open project folder.",
      );
    }
  }

  async function handleLocationChanged(nextLocationId: string) {
    const previousLocationId = locationId;
    const updatedWorkspace = buildUpdatedWorkspace({ locationId: nextLocationId });

    setLocationId(nextLocationId);
    setStatus("Moving project...");

    try {
      const result = await moveProjectLocation(workspacePath, {
        projectId: project.id,
        workspace: updatedWorkspace,
      });
      onWorkspaceChanged(result.workspace);
      onDiscoveredDirectoriesChanged(result.discoveredDirectories);
      onMissingProjectDirectoryIdsChanged(result.missingProjectDirectoryIds);
      onRenamedDirectoryCandidatesChanged(result.renamedDirectoryCandidates);
      setStatus("Project moved.");
    } catch (error) {
      setLocationId(previousLocationId);
      setStatus(
        error instanceof Error ? error.message : "Unable to move project.",
      );
    }
  }

  async function handleDelete(deleteDirectory: boolean) {
    setIsDeleting(true);
    setStatus(
      deleteDirectory
        ? "Deleting project and folder..."
        : "Removing project from app...",
    );

    try {
      const result = await deleteProject(workspacePath, {
        projectId: project.id,
        deleteDirectory,
      });
      onDiscoveredDirectoriesChanged(result.discoveredDirectories);
      onMissingProjectDirectoryIdsChanged(result.missingProjectDirectoryIds);
      onRenamedDirectoryCandidatesChanged(result.renamedDirectoryCandidates);
      onProjectDeleted(result.workspace);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to delete project.",
      );
      setIsDeleting(false);
    }
  }

  function handleAddChecklistItem() {
    const itemTitle = newChecklistTitle.trim();
    if (!itemTitle) {
      setStatus("Checklist item title is required.");
      return;
    }

    setChecklist((currentChecklist) => [
      ...currentChecklist,
      {
        id: newBrowserId("checklist"),
        title: itemTitle,
        completed: false,
      },
    ]);
    setNewChecklistTitle("");
    setStatus("Checklist item added. Autosave pending...");
  }

  function handleChecklistTitleChanged(itemId: string, itemTitle: string) {
    setChecklist((currentChecklist) =>
      currentChecklist.map((item) =>
        item.id === itemId ? { ...item, title: itemTitle } : item,
      ),
    );
  }

  function handleChecklistCompletionChanged(
    itemId: string,
    completed: boolean,
  ) {
    setChecklist((currentChecklist) =>
      currentChecklist.map((item) =>
        item.id === itemId ? { ...item, completed } : item,
      ),
    );
  }

  function handleChecklistItemDeleted(itemId: string) {
    setChecklist((currentChecklist) =>
      currentChecklist.filter((item) => item.id !== itemId),
    );
    setStatus("Checklist item removed. Autosave pending...");
  }

  function handleChecklistPointerDown(
    event: PointerEvent<HTMLButtonElement>,
    itemId: string,
  ) {
    event.preventDefault();
    setDraggedChecklistItemId(itemId);
    setDragOverChecklistItemId(itemId);
  }

  function handleChecklistPointerCancel(event: PointerEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDraggedChecklistItemId(null);
    setDragOverChecklistItemId(null);
  }

  function handleBlockerChanged(blockerProjectId: string, blocked: boolean) {
    setBlockerProjectIds((currentBlockerProjectIds) =>
      blocked && !currentBlockerProjectIds.includes(blockerProjectId)
        ? [...currentBlockerProjectIds, blockerProjectId]
        : currentBlockerProjectIds.filter(
            (currentBlockerProjectId) =>
              currentBlockerProjectId !== blockerProjectId,
          ),
    );
  }

  function handleBlockerToggled(blockerProjectId: string) {
    handleBlockerChanged(
      blockerProjectId,
      !blockerProjectIds.includes(blockerProjectId),
    );
  }

  const availableBlockers = workspace.projects.filter(
    (workspaceProject) => workspaceProject.id !== project.id,
  );
  const selectedBlockers = availableBlockers.filter((availableBlocker) =>
    blockerProjectIds.includes(availableBlocker.id),
  );
  const filteredBlockers = availableBlockers.filter((availableBlocker) =>
    availableBlocker.title
      .toLocaleLowerCase()
      .includes(blockerFilter.trim().toLocaleLowerCase()),
  );
  const circularBlockerPath = findCircularBlockerPath(
    project.id,
    blockerProjectIds,
    workspace.projects,
  );

  return (
    <section className="content-view" aria-labelledby="project-detail-heading">
      <div className="view-heading">
        <div className="detail-title-row">
          <button
            aria-label="Back to board"
            className="icon-button"
            onClick={onBack}
            type="button"
          >
            &lt;
          </button>
          <div>
            <p className="eyebrow">Project</p>
            <h2 id="project-detail-heading">{project.title}</h2>
          </div>
        </div>
      </div>

      <div className="editor-form">
        <section className="title-display-field" aria-labelledby="title-label">
          <div>
            <span id="title-label">Title</span>
            <p>{project.title}</p>
          </div>
          <button
            className="secondary-button"
            onClick={handleTitleModalOpened}
            type="button"
          >
            Change Title
          </button>
        </section>

        <label className="field">
          <span>Description</span>
          <textarea
            rows={5}
            value={description}
            onChange={(event) => setDescription(event.currentTarget.value)}
          />
        </label>

        <div className="form-grid">
          <label className="field">
            <span>Start date</span>
            <input
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.currentTarget.value)}
            />
          </label>

          <label className="field">
            <span>End date</span>
            <input
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.currentTarget.value)}
            />
          </label>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>Due date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.currentTarget.value)}
            />
          </label>

          <label className="field">
            <span>Priority</span>
            <select
              value={priority}
              onChange={(event) =>
                setPriority(event.currentTarget.value as Priority | "")
              }
            >
              <option value="">No priority</option>
              {priorityOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>Location</span>
            <select
              value={locationId}
              onChange={(event) =>
                void handleLocationChanged(event.currentTarget.value)
              }
            >
              <optgroup label="Board columns">
                {workspace.columns.map((column) => (
                  <option key={column.id} value={column.id}>
                    {column.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Other views">
                {workspace.systemLocations.map((systemLocation) => (
                  <option key={systemLocation.id} value={systemLocation.id}>
                    {systemLocation.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>

          <label className="field">
            <span>Swimlane</span>
            <select
              value={swimlaneId}
              onChange={(event) => setSwimlaneId(event.currentTarget.value)}
            >
              {workspace.swimlanes.map((swimlane) => (
                <option key={swimlane.id} value={swimlane.id}>
                  {swimlane.label || "Default swimlane"}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>Tags</span>
          <input
            value={tags}
            onChange={(event) => setTags(event.currentTarget.value)}
          />
        </label>

        <section className="form-section" aria-labelledby="checklist-heading">
          <div>
            <h3 id="checklist-heading">Checklist</h3>
            <p>Track lightweight tasks inside this project.</p>
          </div>

          {checklist.length > 0 ? (
            <ul className="checklist-editor" ref={checklistEditorRef}>
              {checklist.map((item) => (
                <li
                  className={
                    item.id === dragOverChecklistItemId
                      ? "checklist-drop-target"
                      : undefined
                  }
                  data-checklist-item-id={item.id}
                  key={item.id}
                >
                  <button
                    aria-label={`Drag to reorder ${item.title || "checklist item"}`}
                    className="drag-handle"
                    onPointerCancel={handleChecklistPointerCancel}
                    onPointerDown={(event) =>
                      handleChecklistPointerDown(event, item.id)
                    }
                    type="button"
                  >
                    ::
                  </button>
                  <input
                    aria-label={`Mark ${item.title || "checklist item"} complete`}
                    checked={item.completed}
                    onChange={(event) =>
                      handleChecklistCompletionChanged(
                        item.id,
                        event.currentTarget.checked,
                      )
                    }
                    type="checkbox"
                  />
                  <input
                    aria-label="Checklist item title"
                    value={item.title}
                    onChange={(event) =>
                      handleChecklistTitleChanged(
                        item.id,
                        event.currentTarget.value,
                      )
                    }
                  />
                  <button
                    className="secondary-button"
                    onClick={() => handleChecklistItemDeleted(item.id)}
                    type="button"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-state">No checklist items.</p>
          )}

          <div className="inline-entry">
            <input
              aria-label="New checklist item"
              placeholder="Add checklist item"
              value={newChecklistTitle}
              onChange={(event) => setNewChecklistTitle(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleAddChecklistItem();
                }
              }}
            />
            <button
              className="secondary-button"
              onClick={handleAddChecklistItem}
              type="button"
            >
              Add Item
            </button>
          </div>
        </section>

        <section className="form-section" aria-labelledby="blockers-heading">
          <div>
            <h3 id="blockers-heading">Blockers</h3>
            <p>Select projects that are blocking this project.</p>
          </div>

          {availableBlockers.length > 0 ? (
            <div className="multi-combobox" ref={blockerComboboxRef}>
              <div
                aria-controls="blocker-options"
                aria-expanded={blockerComboboxOpen}
                className="combobox-input"
                onClick={() => setBlockerComboboxOpen(true)}
                role="combobox"
              >
                {selectedBlockers.length > 0 ? (
                  <div className="selected-token-list" aria-label="Selected blockers">
                  {selectedBlockers.map((selectedBlocker) => (
                    <span className="selected-token" key={selectedBlocker.id}>
                      {selectedBlocker.title}
                      <button
                        aria-label={`Remove ${selectedBlocker.title}`}
                        onClick={() =>
                          handleBlockerChanged(selectedBlocker.id, false)
                        }
                        type="button"
                      >
                        x
                      </button>
                    </span>
                  ))}
                  </div>
                ) : null}
                <input
                  aria-label="Filter blocker projects"
                  placeholder={
                    selectedBlockers.length > 0
                      ? "Search projects"
                      : "Select blockers"
                  }
                  value={blockerFilter}
                  onFocus={() => setBlockerComboboxOpen(true)}
                  onChange={(event) => {
                    setBlockerFilter(event.currentTarget.value);
                    setBlockerComboboxOpen(true);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setBlockerComboboxOpen(false);
                    }
                  }}
                />
              </div>

              {blockerComboboxOpen ? (
                <div className="combobox-popover">
                  <ul
                    className="combobox-option-list"
                    id="blocker-options"
                    role="listbox"
                    aria-label="Blocker projects"
                  >
                    {filteredBlockers.length > 0 ? (
                      filteredBlockers.map((availableBlocker) => {
                        const selected = blockerProjectIds.includes(
                          availableBlocker.id,
                        );

                        return (
                          <li key={availableBlocker.id}>
                            <button
                              aria-selected={selected}
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() =>
                                handleBlockerToggled(availableBlocker.id)
                              }
                              role="option"
                              type="button"
                            >
                              <span
                                aria-hidden="true"
                                className="option-checkbox"
                                data-selected={selected}
                              />
                              {availableBlocker.title}
                            </button>
                          </li>
                        );
                      })
                    ) : (
                      <li className="combobox-empty">No projects found.</li>
                    )}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="empty-state">No other projects can be selected.</p>
          )}

          {circularBlockerPath ? (
            <div className="warning-panel" role="alert">
              <h3>Circular blocker relationship</h3>
              <p>
                This selection creates a blocker cycle:
                {" "}
                {circularBlockerPath.join(" -> ")}.
              </p>
            </div>
          ) : null}
        </section>

        <div className="editor-actions">
          <span className="folder-path-display" title={projectFolderPath}>
            {truncateMiddle(projectFolderPath, 72)}
          </span>
          <button
            className="secondary-button"
            onClick={handleOpenFolder}
            type="button"
          >
            Open Folder
          </button>
        </div>

        <section className="danger-zone" aria-labelledby="delete-project-heading">
          <div>
            <h3 id="delete-project-heading">Delete project</h3>
            <p>
              Choose whether to keep the project folder on disk or delete it
              along with the app record.
            </p>
          </div>

          {isDeletePanelOpen ? (
            <div className="danger-actions">
              <button
                className="secondary-button"
                disabled={isDeleting}
                onClick={() => setIsDeletePanelOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="secondary-button"
                disabled={isDeleting}
                onClick={() => handleDelete(false)}
                type="button"
              >
                Remove From App Only
              </button>
              <button
                className="danger-button"
                disabled={isDeleting}
                onClick={() => handleDelete(true)}
                type="button"
              >
                Delete Folder Too
              </button>
            </div>
          ) : (
            <button
              className="danger-button"
              onClick={() => setIsDeletePanelOpen(true)}
              type="button"
            >
              Delete Project
            </button>
          )}
        </section>

        <p className="status-line" role="status">
          {status}
        </p>
      </div>

      {titleModalOpen ? (
        <div className="modal-backdrop" role="presentation">
          <section
            aria-labelledby="change-title-heading"
            aria-modal="true"
            className="modal-panel"
            role="dialog"
          >
            <div>
              <h3 id="change-title-heading">Change title</h3>
              <p>
                Enter a new title and choose whether to rename the project
                folder on disk.
              </p>
            </div>

            <label className="field">
              <span>New title</span>
              <input
                autoFocus
                value={draftTitle}
                onChange={(event) => setDraftTitle(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setTitleModalOpen(false);
                  }
                }}
              />
            </label>

            <div className="modal-actions">
              <button
                className="secondary-button"
                disabled={isTitleSaving}
                onClick={() => setTitleModalOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="secondary-button"
                disabled={isTitleSaving}
                onClick={() => handleTitleChanged(false)}
                type="button"
              >
                Keep Folder Name
              </button>
              <button
                className="primary-button"
                disabled={isTitleSaving}
                onClick={() => handleTitleChanged(true)}
                type="button"
              >
                Rename Folder
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

function parseTags(tags: string) {
  return tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function truncateMiddle(value: string, maxLength: number) {
  if (value.length <= maxLength) {
    return value;
  }

  const availableLength = maxLength - 3;
  const leadingLength = Math.ceil(availableLength / 2);
  const trailingLength = Math.floor(availableLength / 2);

  return `${value.slice(0, leadingLength)}...${value.slice(
    value.length - trailingLength,
  )}`;
}

function getProjectFolderPath(
  workspacePath: string,
  workspace: WorkspaceFileV1,
  project: Project,
) {
  const systemLocation = workspace.systemLocations.find(
    (location) => location.id === project.locationId,
  );

  if (systemLocation?.role === "archive") {
    return `${workspacePath}/ARCHIVE/${project.directoryName}`;
  }

  if (systemLocation?.role === "icebox") {
    return `${workspacePath}/ICEBOX/${project.directoryName}`;
  }

  return `${workspacePath}/${project.directoryName}`;
}

function newBrowserId(prefix: string) {
  if ("randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function reorderChecklistItems(
  checklist: ChecklistItem[],
  sourceItemId: string,
  targetItemId: string,
) {
  const sourceIndex = checklist.findIndex((item) => item.id === sourceItemId);
  const targetIndex = checklist.findIndex((item) => item.id === targetItemId);

  if (sourceIndex < 0 || targetIndex < 0) {
    return checklist;
  }

  const reorderedChecklist = [...checklist];
  const [movedItem] = reorderedChecklist.splice(sourceIndex, 1);
  reorderedChecklist.splice(targetIndex, 0, movedItem);

  return reorderedChecklist;
}

function findCircularBlockerPath(
  projectId: string,
  draftBlockerProjectIds: string[],
  projects: Project[],
) {
  const projectTitleById = new Map(
    projects.map((project) => [project.id, project.title]),
  );
  const blockerIdsByProjectId = new Map(
    projects.map((project) => [
      project.id,
      project.id === projectId
        ? draftBlockerProjectIds
        : project.blockerProjectIds,
    ]),
  );

  for (const blockerProjectId of draftBlockerProjectIds) {
    const cyclePath = findPathToProject(
      blockerProjectId,
      projectId,
      blockerIdsByProjectId,
      new Set([projectId]),
    );

    if (cyclePath) {
      return [projectId, ...cyclePath].map(
        (cycleProjectId) => projectTitleById.get(cycleProjectId) ?? cycleProjectId,
      );
    }
  }

  return null;
}

function findPathToProject(
  currentProjectId: string,
  targetProjectId: string,
  blockerIdsByProjectId: Map<string, string[]>,
  visitedProjectIds: Set<string>,
): string[] | null {
  if (currentProjectId === targetProjectId) {
    return [currentProjectId];
  }

  if (visitedProjectIds.has(currentProjectId)) {
    return null;
  }

  visitedProjectIds.add(currentProjectId);

  for (const blockerProjectId of blockerIdsByProjectId.get(currentProjectId) ?? []) {
    const path = findPathToProject(
      blockerProjectId,
      targetProjectId,
      blockerIdsByProjectId,
      visitedProjectIds,
    );

    if (path) {
      return [currentProjectId, ...path];
    }
  }

  return null;
}
