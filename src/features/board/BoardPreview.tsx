import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { saveWorkspace } from "../../lib/api";
import { type Project, type WorkspaceFileV1 } from "../../types/workspace";

type BoardModalState =
  | { kind: "add-column"; value: string }
  | { kind: "rename-column"; columnId: string; value: string }
  | { kind: "delete-column"; columnId: string; destinationColumnId: string }
  | { kind: "add-swimlane"; value: string }
  | { kind: "rename-swimlane"; swimlaneId: string; value: string }
  | { kind: "delete-swimlane"; swimlaneId: string }
  | null;

type BoardDropTarget =
  | {
      insertionIndex: number;
      kind: "cell";
      columnId: string;
      swimlaneId: string;
    };

type DragSession = {
  isDragging: boolean;
  itemId: string;
  kind: "column" | "project" | "swimlane";
  startX: number;
  startY: number;
};

type PersistOptions = {
  debounce?: boolean;
};

type BoardDensity = "default" | "compact";

type BoardPreviewProps = {
  onCreateProject: () => void;
  onOpenProject: (projectId: string) => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function BoardPreview({
  onCreateProject,
  onOpenProject,
  onWorkspaceChanged,
  workspace,
  workspacePath,
}: BoardPreviewProps) {
  const [status, setStatus] = useState("Board ready.");
  const [modalState, setModalState] = useState<BoardModalState>(null);
  const [boardDensity, setBoardDensity] = useState<BoardDensity>("default");
  const [draggedProjectId, setDraggedProjectId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<BoardDropTarget | null>(
    null,
  );
  const [draggedColumnId, setDraggedColumnId] = useState<string | null>(null);
  const [dragOverColumnId, setDragOverColumnId] = useState<string | null>(null);
  const [draggedSwimlaneId, setDraggedSwimlaneId] = useState<string | null>(
    null,
  );
  const [dragOverSwimlaneId, setDragOverSwimlaneId] = useState<string | null>(
    null,
  );
  const [failedWorkspaceSave, setFailedWorkspaceSave] =
    useState<WorkspaceFileV1 | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const debouncedSaveTimerRef = useRef<number | null>(null);
  const pendingWorkspaceSaveRef = useRef<WorkspaceFileV1 | null>(null);
  const pendingCardFocusIdRef = useRef<string | null>(null);
  const suppressNextCardClickIdRef = useRef<string | null>(null);
  const isStructureDragging = draggedColumnId !== null || draggedSwimlaneId !== null;
  const isProjectDragging = draggedProjectId !== null;
  const boardGridTemplateColumns = `minmax(128px, 0.6fr) repeat(${workspace.columns.length}, minmax(168px, 1fr))`;

  function persistWorkspace(
    updatedWorkspace: WorkspaceFileV1,
    options: PersistOptions = {},
  ) {
    onWorkspaceChanged(updatedWorkspace);

    if (options.debounce) {
      pendingWorkspaceSaveRef.current = updatedWorkspace;
      setStatus("Board changes pending...");

      if (debouncedSaveTimerRef.current !== null) {
        window.clearTimeout(debouncedSaveTimerRef.current);
      }

      debouncedSaveTimerRef.current = window.setTimeout(() => {
        debouncedSaveTimerRef.current = null;
        const pendingWorkspace = pendingWorkspaceSaveRef.current;
        pendingWorkspaceSaveRef.current = null;

        if (pendingWorkspace) {
          void saveBoardWorkspace(pendingWorkspace);
        }
      }, 600);
      return;
    }

    if (debouncedSaveTimerRef.current !== null) {
      window.clearTimeout(debouncedSaveTimerRef.current);
      debouncedSaveTimerRef.current = null;
      pendingWorkspaceSaveRef.current = null;
    }

    void saveBoardWorkspace(updatedWorkspace);
  }

  async function saveBoardWorkspace(updatedWorkspace: WorkspaceFileV1) {
    setStatus("Saving board...");

    try {
      await saveWorkspace(workspacePath, updatedWorkspace);
      setFailedWorkspaceSave(null);
      setStatus("Board saved.");
    } catch (error) {
      setFailedWorkspaceSave(updatedWorkspace);
      setStatus(error instanceof Error ? error.message : "Unable to save board.");
    }
  }

  function handleSaveRetried() {
    if (!failedWorkspaceSave) {
      return;
    }

    void saveBoardWorkspace(failedWorkspaceSave);
  }

  useLayoutEffect(() => {
    const projectId = pendingCardFocusIdRef.current;
    if (!projectId) {
      return;
    }

    const card = document.querySelector<HTMLElement>(
      `[data-project-card-id="${projectId}"]`,
    );
    if (!card) {
      return;
    }

    card.focus();
    pendingCardFocusIdRef.current = null;
  }, [workspace.projects]);

  useEffect(() => {
    return () => {
      removePointerDragListeners();
      if (debouncedSaveTimerRef.current !== null) {
        window.clearTimeout(debouncedSaveTimerRef.current);
      }
      if (pendingWorkspaceSaveRef.current) {
        void saveWorkspace(workspacePath, pendingWorkspaceSaveRef.current);
      }
    };
  }, []);

  function handleModalSubmitted() {
    if (!modalState) {
      return;
    }

    if (
      (modalState.kind === "add-column" ||
        modalState.kind === "rename-column" ||
        modalState.kind === "add-swimlane") &&
      !modalState.value.trim()
    ) {
      setStatus("Name is required.");
      return;
    }

    if (modalState.kind === "add-column") {
      const trimmedLabel = modalState.value.trim();
      persistWorkspace({
        ...workspace,
        columns: [
          ...workspace.columns,
          { id: newBrowserId("column"), label: trimmedLabel },
        ],
        updatedAt: new Date().toISOString(),
      });
    }

    if (modalState.kind === "rename-column") {
      const trimmedLabel = modalState.value.trim();
      persistWorkspace({
        ...workspace,
        columns: workspace.columns.map((column) =>
          column.id === modalState.columnId
            ? { ...column, label: trimmedLabel }
            : column,
        ),
        updatedAt: new Date().toISOString(),
      });
    }

    if (modalState.kind === "add-swimlane") {
      const trimmedLabel = modalState.value.trim();
      persistWorkspace({
        ...workspace,
        swimlanes: [
          ...workspace.swimlanes,
          {
            id: newBrowserId("swimlane"),
            label: trimmedLabel,
            isDefault: false,
          },
        ],
        updatedAt: new Date().toISOString(),
      });
    }

    if (modalState.kind === "delete-column") {
      persistWorkspace({
        ...workspace,
        columns: workspace.columns.filter(
          (column) => column.id !== modalState.columnId,
        ),
        projects: workspace.projects.map((project) =>
          project.locationId === modalState.columnId
            ? { ...project, locationId: modalState.destinationColumnId }
            : project,
        ),
        updatedAt: new Date().toISOString(),
      });
    }

    if (modalState.kind === "rename-swimlane") {
      const trimmedLabel = modalState.value.trim();
      persistWorkspace({
        ...workspace,
        swimlanes: workspace.swimlanes.map((swimlane) =>
          swimlane.id === modalState.swimlaneId
            ? { ...swimlane, label: trimmedLabel }
            : swimlane,
        ),
        updatedAt: new Date().toISOString(),
      });
    }

    if (modalState.kind === "delete-swimlane") {
      const defaultSwimlane = workspace.swimlanes.find(
        (swimlane) => swimlane.isDefault,
      );

      if (!defaultSwimlane || defaultSwimlane.id === modalState.swimlaneId) {
        setStatus("The default swimlane cannot be deleted.");
        return;
      }

      persistWorkspace({
        ...workspace,
        swimlanes: workspace.swimlanes.filter(
          (swimlane) => swimlane.id !== modalState.swimlaneId,
        ),
        projects: workspace.projects.map((project) =>
          project.swimlaneId === modalState.swimlaneId
            ? { ...project, swimlaneId: defaultSwimlane.id }
            : project,
        ),
        updatedAt: new Date().toISOString(),
      });
    }

    setModalState(null);
  }

  function handleModalValueChanged(value: string) {
    if (!modalState) {
      return;
    }

    if (
      modalState.kind === "delete-column" ||
      modalState.kind === "delete-swimlane"
    ) {
      return;
    }

    setModalState({ ...modalState, value });
  }

  function handleDeleteColumnDestinationChanged(destinationColumnId: string) {
    if (!modalState || modalState.kind !== "delete-column") {
      return;
    }

    setModalState({ ...modalState, destinationColumnId });
  }

  function handleColumnAdded() {
    setModalState({ kind: "add-column", value: "" });
  }

  function handleColumnRenamed(columnId: string, currentLabel: string) {
    setModalState({
      kind: "rename-column",
      columnId,
      value: currentLabel,
    });
  }

  function handleColumnDeleteRequested(columnId: string) {
    if (workspace.columns.length <= 1) {
      setStatus("At least one board column is required.");
      return;
    }

    const destinationColumn = workspace.columns.find(
      (column) => column.id !== columnId,
    );

    if (!destinationColumn) {
      setStatus("Choose another column before deleting this one.");
      return;
    }

    setModalState({
      kind: "delete-column",
      columnId,
      destinationColumnId: destinationColumn.id,
    });
  }

  function handleColumnMoved(columnId: string, direction: -1 | 1) {
    const columnIndex = workspace.columns.findIndex(
      (column) => column.id === columnId,
    );
    const targetIndex = columnIndex + direction;
    if (columnIndex < 0 || targetIndex < 0 || targetIndex >= workspace.columns.length) {
      return;
    }

    persistWorkspace(
      {
        ...workspace,
        columns: moveArrayItem(workspace.columns, columnIndex, targetIndex),
        updatedAt: new Date().toISOString(),
      },
      { debounce: true },
    );
  }

  function handleSwimlaneAdded() {
    setModalState({ kind: "add-swimlane", value: "" });
  }

  function handleSwimlaneRenamed(swimlaneId: string, currentLabel: string) {
    setModalState({
      kind: "rename-swimlane",
      swimlaneId,
      value: currentLabel,
    });
  }

  function handleSwimlaneDeleteRequested(swimlaneId: string, isDefault: boolean) {
    if (isDefault) {
      setStatus("The default swimlane cannot be deleted.");
      return;
    }

    setModalState({ kind: "delete-swimlane", swimlaneId });
  }

  function handleSwimlaneMoved(swimlaneId: string, direction: -1 | 1) {
    const swimlaneIndex = workspace.swimlanes.findIndex(
      (swimlane) => swimlane.id === swimlaneId,
    );
    const targetIndex = swimlaneIndex + direction;
    if (
      swimlaneIndex < 0 ||
      targetIndex < 0 ||
      targetIndex >= workspace.swimlanes.length
    ) {
      return;
    }

    persistWorkspace(
      {
        ...workspace,
        swimlanes: moveArrayItem(workspace.swimlanes, swimlaneIndex, targetIndex),
        updatedAt: new Date().toISOString(),
      },
      { debounce: true },
    );
  }

  function updateProject(projectId: string, update: Partial<Project>) {
    persistWorkspace(
      {
        ...workspace,
        projects: workspace.projects.map((project) =>
          project.id === projectId
            ? { ...project, ...update, updatedAt: new Date().toISOString() }
            : project,
        ),
        updatedAt: new Date().toISOString(),
      },
      { debounce: true },
    );
  }

  function handleProjectColumnMoved(project: Project, direction: -1 | 1) {
    const columnIndex = workspace.columns.findIndex(
      (column) => column.id === project.locationId,
    );
    const targetColumn = workspace.columns[columnIndex + direction];
    if (!targetColumn) {
      return;
    }

    updateProject(project.id, {
      locationId: targetColumn.id,
      order: nextProjectOrder(workspace.projects, targetColumn.id, project.swimlaneId),
      ...getAutomaticStartDateUpdate(
        project,
        project.locationId,
        targetColumn.id,
        workspace.columns,
      ),
      ...getAutomaticEndDateUpdate(project, targetColumn.id, workspace.columns),
    });
  }

  function queueCardFocus(projectId: string) {
    pendingCardFocusIdRef.current = projectId;
  }

  function handleProjectOpened(projectId: string) {
    if (suppressNextCardClickIdRef.current === projectId) {
      suppressNextCardClickIdRef.current = null;
      return;
    }

    onOpenProject(projectId);
  }

  function handleProjectOrderMoved(project: Project, direction: -1 | 1) {
    const groupedProjects = workspace.projects
      .filter(
        (candidate) =>
          candidate.locationId === project.locationId &&
          candidate.swimlaneId === project.swimlaneId,
      )
      .sort((left, right) => left.order - right.order);
    const projectIndex = groupedProjects.findIndex(
      (candidate) => candidate.id === project.id,
    );
    const targetProject = groupedProjects[projectIndex + direction];

    if (!targetProject) {
      return;
    }

    persistWorkspace(
      {
        ...workspace,
        projects: workspace.projects.map((candidate) => {
          if (candidate.id === project.id) {
            return {
              ...candidate,
              order: targetProject.order,
              updatedAt: new Date().toISOString(),
            };
          }
          if (candidate.id === targetProject.id) {
            return {
              ...candidate,
              order: project.order,
              updatedAt: new Date().toISOString(),
            };
          }
          return candidate;
        }),
        updatedAt: new Date().toISOString(),
      },
      { debounce: true },
    );
  }

  function handleProjectSwimlaneMoved(project: Project, direction: -1 | 1) {
    const swimlaneIndex = workspace.swimlanes.findIndex(
      (swimlane) => swimlane.id === project.swimlaneId,
    );
    const targetSwimlane = workspace.swimlanes[swimlaneIndex + direction];

    if (!targetSwimlane) {
      return;
    }

    updateProject(project.id, {
      swimlaneId: targetSwimlane.id,
      order: nextProjectOrder(
        workspace.projects,
        project.locationId,
        targetSwimlane.id,
      ),
    });
  }

  function handleProjectDragStarted(projectId: string, event: React.PointerEvent) {
    startPointerDrag("project", projectId, event);
  }

  function handleColumnDragStarted(columnId: string, event: React.PointerEvent) {
    startPointerDrag("column", columnId, event);
  }

  function handleSwimlaneDragStarted(
    swimlaneId: string,
    event: React.PointerEvent,
  ) {
    startPointerDrag("swimlane", swimlaneId, event);
  }

  function startPointerDrag(
    kind: DragSession["kind"],
    itemId: string,
    event: React.PointerEvent,
  ) {
    const target = event.target;
    if (
      event.button !== 0 ||
      (target instanceof HTMLElement && target.closest("button"))
    ) {
      return;
    }

    dragSessionRef.current = {
      isDragging: false,
      itemId,
      kind,
      startX: event.clientX,
      startY: event.clientY,
    };
    event.preventDefault();
    clearTextSelection();
    window.addEventListener("pointermove", handleWindowPointerMoved);
    window.addEventListener("pointerup", handleWindowPointerReleased);
    window.addEventListener("pointercancel", handleWindowPointerCanceled);
    window.addEventListener("keydown", handleWindowDragKeyDown);
  }

  function handleWindowPointerMoved(event: PointerEvent) {
    const dragSession = dragSessionRef.current;
    if (!dragSession) {
      return;
    }

    const movement = Math.hypot(
      event.clientX - dragSession.startX,
      event.clientY - dragSession.startY,
    );
    if (!dragSession.isDragging && movement < 5) {
      return;
    }

    event.preventDefault();
    clearTextSelection();
    dragSession.isDragging = true;
    updatePointerDragState(dragSession, event.clientX, event.clientY);
  }

  function handleWindowPointerReleased(event: PointerEvent) {
    const dragSession = dragSessionRef.current;
    if (!dragSession) {
      return;
    }

    const target =
      dragSession.kind === "project"
        ? getPointerDropTarget(event.clientX, event.clientY, dragSession.itemId)
        : null;
    const projectId = dragSession.itemId;
    const columnId = dragSession.itemId;
    const swimlaneId = dragSession.itemId;
    const columnDropTarget = getColumnDropTarget(event.clientX, event.clientY);
    const swimlaneDropTarget = getSwimlaneDropTarget(
      event.clientX,
      event.clientY,
    );
    const shouldDropProject =
      dragSession.kind === "project" && dragSession.isDragging && target !== null;
    const shouldDropColumn =
      dragSession.kind === "column" &&
      dragSession.isDragging &&
      columnDropTarget !== null;
    const shouldDropSwimlane =
      dragSession.kind === "swimlane" &&
      dragSession.isDragging &&
      swimlaneDropTarget !== null;
    removePointerDragListeners();
    dragSessionRef.current = null;
    clearTextSelection();

    if (shouldDropProject && target) {
      event.preventDefault();
      suppressNextCardClickIdRef.current = projectId;
      handleProjectDropped(projectId, target);
      return;
    }

    if (shouldDropColumn && columnDropTarget) {
      event.preventDefault();
      handleColumnDropped(columnId, columnDropTarget);
      return;
    }

    if (shouldDropSwimlane && swimlaneDropTarget) {
      event.preventDefault();
      handleSwimlaneDropped(swimlaneId, swimlaneDropTarget);
      return;
    }

    handlePointerDragEnded();
  }

  function handleWindowPointerCanceled() {
    cancelPointerDrag();
  }

  function handleWindowDragKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape") {
      return;
    }

    event.preventDefault();
    cancelPointerDrag();
  }

  function removePointerDragListeners() {
    window.removeEventListener("pointermove", handleWindowPointerMoved);
    window.removeEventListener("pointerup", handleWindowPointerReleased);
    window.removeEventListener("pointercancel", handleWindowPointerCanceled);
    window.removeEventListener("keydown", handleWindowDragKeyDown);
  }

  function cancelPointerDrag() {
    removePointerDragListeners();
    dragSessionRef.current = null;
    handlePointerDragEnded();
  }

  function updatePointerDragState(
    dragSession: DragSession,
    clientX: number,
    clientY: number,
  ) {
    if (dragSession.kind === "project") {
      setDraggedProjectId(dragSession.itemId);
      setDragOverTarget(getPointerDropTarget(clientX, clientY, dragSession.itemId));
      setDraggedColumnId(null);
      setDragOverColumnId(null);
      setDraggedSwimlaneId(null);
      setDragOverSwimlaneId(null);
      return;
    }

    if (dragSession.kind === "column") {
      setDraggedColumnId(dragSession.itemId);
      setDragOverColumnId(getColumnDropTarget(clientX, clientY));
      setDraggedProjectId(null);
      setDragOverTarget(null);
      setDraggedSwimlaneId(null);
      setDragOverSwimlaneId(null);
      return;
    }

    setDraggedSwimlaneId(dragSession.itemId);
    setDragOverSwimlaneId(getSwimlaneDropTarget(clientX, clientY));
    setDraggedProjectId(null);
    setDragOverTarget(null);
    setDraggedColumnId(null);
    setDragOverColumnId(null);
  }

  function getPointerDropTarget(
    clientX: number,
    clientY: number,
    draggedProjectId: string,
  ) {
    const element = document.elementFromPoint(clientX, clientY);
    if (!(element instanceof HTMLElement)) {
      return null;
    }

    const boardCell = element.closest<HTMLElement>("[data-board-cell='true']");
    const columnId = boardCell?.dataset.columnId;
    const swimlaneId = boardCell?.dataset.swimlaneId;

    if (!columnId || !swimlaneId) {
      return null;
    }

    const targetCards = Array.from(
      boardCell.querySelectorAll<HTMLElement>("[data-project-card-id]"),
    ).filter((card) => card.dataset.projectCardId !== draggedProjectId);
    const insertionIndex = targetCards.findIndex((card) => {
      const rect = card.getBoundingClientRect();
      return clientY < rect.top + rect.height / 2;
    });
    const resolvedInsertionIndex =
      insertionIndex === -1 ? targetCards.length : insertionIndex;

    return {
      insertionIndex: resolvedInsertionIndex,
      kind: "cell",
      columnId,
      swimlaneId,
    } satisfies BoardDropTarget;
  }

  function getColumnDropTarget(clientX: number, clientY: number) {
    const element = document.elementFromPoint(clientX, clientY);
    if (!(element instanceof HTMLElement)) {
      return null;
    }

    return element.closest<HTMLElement>("[data-column-heading-id]")?.dataset
      .columnHeadingId ?? null;
  }

  function getSwimlaneDropTarget(clientX: number, clientY: number) {
    const element = document.elementFromPoint(clientX, clientY);
    if (!(element instanceof HTMLElement)) {
      return null;
    }

    return element.closest<HTMLElement>("[data-swimlane-heading-id]")?.dataset
      .swimlaneHeadingId ?? null;
  }

  function handlePointerDragEnded() {
    clearTextSelection();
    setDraggedProjectId(null);
    setDragOverTarget(null);
    setDraggedColumnId(null);
    setDragOverColumnId(null);
    setDraggedSwimlaneId(null);
    setDragOverSwimlaneId(null);
  }

  function handleProjectDragEnded() {
    handlePointerDragEnded();
  }

  function handleProjectDropped(draggedProjectId: string, target: BoardDropTarget) {
    const draggedProject = workspace.projects.find(
      (project) => project.id === draggedProjectId,
    );
    if (!draggedProject) {
      handleProjectDragEnded();
      return;
    }

    const targetColumnId = target.columnId;
    const targetSwimlaneId = target.swimlaneId;
    const targetProjects = workspace.projects
      .filter(
        (project) =>
          project.id !== draggedProject.id &&
          project.locationId === targetColumnId &&
          project.swimlaneId === targetSwimlaneId,
      )
      .sort((left, right) => left.order - right.order);
    const insertionIndex = Math.min(target.insertionIndex, targetProjects.length);
    const reorderedTargetProjects = [
      ...targetProjects.slice(0, insertionIndex),
      {
        ...draggedProject,
        locationId: targetColumnId,
        swimlaneId: targetSwimlaneId,
      },
      ...targetProjects.slice(insertionIndex),
    ];

    const orderByProjectId = new Map(
      reorderedTargetProjects.map((project, index) => [
        project.id,
        index + 1,
      ]),
    );

    persistWorkspace(
      {
        ...workspace,
        projects: workspace.projects.map((project) => {
          const nextOrder = orderByProjectId.get(project.id);
          if (nextOrder === undefined) {
            return project;
          }

          return {
            ...project,
            locationId: targetColumnId,
            swimlaneId: targetSwimlaneId,
            order: nextOrder,
            ...getAutomaticStartDateUpdate(
              project,
              project.locationId,
              targetColumnId,
              workspace.columns,
            ),
            ...getAutomaticEndDateUpdate(project, targetColumnId, workspace.columns),
            updatedAt: new Date().toISOString(),
          };
        }),
        updatedAt: new Date().toISOString(),
      },
      { debounce: true },
    );
    handleProjectDragEnded();
  }

  function handleColumnDropped(columnId: string, targetColumnId: string) {
    const columnIndex = workspace.columns.findIndex(
      (column) => column.id === columnId,
    );
    const targetIndex = workspace.columns.findIndex(
      (column) => column.id === targetColumnId,
    );

    if (columnIndex < 0 || targetIndex < 0 || columnIndex === targetIndex) {
      handlePointerDragEnded();
      return;
    }

    persistWorkspace(
      {
        ...workspace,
        columns: moveArrayItem(workspace.columns, columnIndex, targetIndex),
        updatedAt: new Date().toISOString(),
      },
      { debounce: true },
    );
    handlePointerDragEnded();
  }

  function handleSwimlaneDropped(swimlaneId: string, targetSwimlaneId: string) {
    const swimlaneIndex = workspace.swimlanes.findIndex(
      (swimlane) => swimlane.id === swimlaneId,
    );
    const targetIndex = workspace.swimlanes.findIndex(
      (swimlane) => swimlane.id === targetSwimlaneId,
    );

    if (
      swimlaneIndex < 0 ||
      targetIndex < 0 ||
      swimlaneIndex === targetIndex
    ) {
      handlePointerDragEnded();
      return;
    }

    persistWorkspace(
      {
        ...workspace,
        swimlanes: moveArrayItem(workspace.swimlanes, swimlaneIndex, targetIndex),
        updatedAt: new Date().toISOString(),
      },
      { debounce: true },
    );
    handlePointerDragEnded();
  }

  return (
    <section className="board-view" aria-labelledby="board-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Board</p>
          <h2 id="board-heading">Workspace board</h2>
        </div>
        <button
          className="primary-button"
          onClick={onCreateProject}
          type="button"
        >
          New Project
        </button>
      </div>

      <div className="board-toolbar" aria-label="Board structure controls">
        <button className="secondary-button" onClick={handleColumnAdded} type="button">
          Add Column
        </button>
        <button
          className="secondary-button"
          onClick={handleSwimlaneAdded}
          type="button"
        >
          Add Swimlane
        </button>
        <div className="board-save-status">
          <div className="segmented-control" aria-label="Card density">
            <button
              aria-pressed={boardDensity === "default"}
              onClick={() => setBoardDensity("default")}
              type="button"
            >
              Default
            </button>
            <button
              aria-pressed={boardDensity === "compact"}
              onClick={() => setBoardDensity("compact")}
              type="button"
            >
              Compact
            </button>
          </div>
          {failedWorkspaceSave ? (
            <p className="status-line" role="status">
              {status}
            </p>
          ) : null}
          {failedWorkspaceSave ? (
            <button
              className="secondary-button compact-button"
              onClick={handleSaveRetried}
              type="button"
            >
              Retry
            </button>
          ) : null}
        </div>
      </div>

      <div
        className={[
          "board-grid",
          isStructureDragging ? "board-grid-structure-dragging" : "",
          isProjectDragging ? "board-grid-project-dragging" : "",
          boardDensity === "compact" ? "board-grid-compact" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        role="table"
        aria-label="Kanban board"
        style={{ gridTemplateColumns: boardGridTemplateColumns }}
      >
        <div
          className="board-header-row"
          role="row"
          style={{ gridTemplateColumns: boardGridTemplateColumns }}
        >
          <div className="board-corner" role="columnheader">
            Swimlane
          </div>
          {workspace.columns.map((column, columnIndex) => (
            <div
              className={[
                "column-heading",
                "structure-draggable",
                draggedColumnId === column.id ? "structure-dragging" : "",
                dragOverColumnId === column.id ? "structure-drop-target" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              data-column-heading-id={column.id}
              key={column.id}
              onPointerDown={(event) => handleColumnDragStarted(column.id, event)}
              role="columnheader"
            >
              <span>{column.label}</span>
              <div className="header-actions">
                <button
                  aria-label={`Move ${column.label} left`}
                  disabled={columnIndex === 0}
                  onClick={() => handleColumnMoved(column.id, -1)}
                  type="button"
                >
                  &lt;
                </button>
                <button
                  aria-label={`Move ${column.label} right`}
                  disabled={columnIndex === workspace.columns.length - 1}
                  onClick={() => handleColumnMoved(column.id, 1)}
                  type="button"
                >
                  &gt;
                </button>
                <button
                  aria-label={`Rename ${column.label}`}
                  onClick={() => handleColumnRenamed(column.id, column.label)}
                  type="button"
                >
                  Edit
                </button>
                <button
                  aria-label={`Delete ${column.label}`}
                  disabled={workspace.columns.length <= 1}
                  onClick={() => handleColumnDeleteRequested(column.id)}
                  type="button"
                >
                  Del
                </button>
              </div>
            </div>
          ))}
        </div>

        <div
          className="board-body-grid"
          role="rowgroup"
          style={{ gridTemplateColumns: boardGridTemplateColumns }}
        >
          {workspace.swimlanes.map((swimlane, swimlaneIndex) => (
            <BoardSwimlane
              columns={workspace.columns}
              key={swimlane.id}
              label={getVisibleSwimlaneLabel(swimlane)}
              onMoveDown={() => handleSwimlaneMoved(swimlane.id, 1)}
              onMoveUp={() => handleSwimlaneMoved(swimlane.id, -1)}
              rowLabel={swimlane.label || "Default swimlane"}
              canMoveDown={swimlaneIndex < workspace.swimlanes.length - 1}
              canMoveUp={swimlaneIndex > 0}
              isDefault={swimlane.isDefault}
              onDelete={() =>
                handleSwimlaneDeleteRequested(swimlane.id, swimlane.isDefault)
              }
              onRename={() =>
                handleSwimlaneRenamed(swimlane.id, swimlane.label)
              }
              onOpenProject={handleProjectOpened}
              onMoveProjectDown={(project) => handleProjectOrderMoved(project, 1)}
              onMoveProjectLeft={(project) =>
                handleProjectColumnMoved(project, -1)
              }
              onMoveProjectRight={(project) =>
                handleProjectColumnMoved(project, 1)
              }
              onMoveProjectUp={(project) => handleProjectOrderMoved(project, -1)}
              onMoveProjectSwimlaneDown={(project) =>
                handleProjectSwimlaneMoved(project, 1)
              }
              onMoveProjectSwimlaneUp={(project) =>
                handleProjectSwimlaneMoved(project, -1)
              }
              onKeyboardMove={(projectId) => queueCardFocus(projectId)}
              draggedProjectId={draggedProjectId}
              dragOverTarget={dragOverTarget}
              draggedSwimlaneId={draggedSwimlaneId}
              dragOverSwimlaneId={dragOverSwimlaneId}
              onProjectDragStarted={handleProjectDragStarted}
              onSwimlaneDragStarted={handleSwimlaneDragStarted}
              projects={workspace.projects}
              swimlaneId={swimlane.id}
            />
          ))}
        </div>
      </div>

      {modalState ? (
        <div className="modal-backdrop" role="presentation">
          <section
            aria-labelledby="board-modal-heading"
            aria-modal="true"
            className="modal-panel"
            role="dialog"
          >
            <div>
              <h3 id="board-modal-heading">{getModalTitle(modalState)}</h3>
              <p>{getModalDescription(modalState)}</p>
            </div>

            {modalState.kind === "delete-column" ? (
              <label className="field">
                <span>Move projects to</span>
                <select
                  autoFocus
                  value={modalState.destinationColumnId}
                  onChange={(event) =>
                    handleDeleteColumnDestinationChanged(
                      event.currentTarget.value,
                    )
                  }
                >
                  {workspace.columns
                    .filter((column) => column.id !== modalState.columnId)
                    .map((column) => (
                      <option key={column.id} value={column.id}>
                        {column.label}
                      </option>
                    ))}
                </select>
              </label>
            ) : modalState.kind === "delete-swimlane" ? (
              <p className="view-description">
                Projects in this swimlane will move to the default swimlane.
              </p>
            ) : (
              <label className="field">
                <span>Name</span>
                <input
                  autoFocus
                  value={modalState.value}
                  onChange={(event) =>
                    handleModalValueChanged(event.currentTarget.value)
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setModalState(null);
                    }
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleModalSubmitted();
                    }
                  }}
                />
              </label>
            )}

            <div className="modal-actions">
              <button
                className="secondary-button"
                onClick={() => setModalState(null)}
                type="button"
              >
                Cancel
              </button>
              <button
                className={
                  modalState.kind === "delete-column" ||
                  modalState.kind === "delete-swimlane"
                    ? "danger-button"
                    : "primary-button"
                }
                onClick={handleModalSubmitted}
                type="button"
              >
                {modalState.kind === "delete-column" ||
                modalState.kind === "delete-swimlane"
                  ? "Delete"
                  : "Save"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
}

function getVisibleSwimlaneLabel(
  swimlane: WorkspaceFileV1["swimlanes"][number],
) {
  if (swimlane.isDefault && swimlane.label === "Default") {
    return "";
  }

  return swimlane.label;
}

function getModalTitle(modalState: Exclude<BoardModalState, null>) {
  switch (modalState.kind) {
    case "add-column":
      return "Add column";
    case "rename-column":
      return "Rename column";
    case "delete-column":
      return "Delete column";
    case "add-swimlane":
      return "Add swimlane";
    case "rename-swimlane":
      return "Rename swimlane";
    case "delete-swimlane":
      return "Delete swimlane";
  }
}

function getModalDescription(modalState: Exclude<BoardModalState, null>) {
  switch (modalState.kind) {
    case "add-column":
      return "Create a new board column for project workflow state.";
    case "rename-column":
      return "Update the column label without changing project assignments.";
    case "delete-column":
      return "Choose where projects in this column should move before deleting it.";
    case "add-swimlane":
      return "Create a new swimlane for grouping projects across columns.";
    case "rename-swimlane":
      return "Update the swimlane label. Leave it blank for an unnamed default swimlane.";
    case "delete-swimlane":
      return "Confirm deletion of this swimlane.";
  }
}

function BoardSwimlane({
  canMoveDown,
  canMoveUp,
  columns,
  isDefault,
  label,
  onDelete,
  onMoveProjectDown,
  onMoveProjectLeft,
  onMoveProjectRight,
  onMoveProjectSwimlaneDown,
  onMoveProjectSwimlaneUp,
  onKeyboardMove,
  draggedProjectId,
  dragOverTarget,
  draggedSwimlaneId,
  dragOverSwimlaneId,
  onMoveProjectUp,
  onMoveDown,
  onMoveUp,
  onOpenProject,
  onProjectDragStarted,
  onSwimlaneDragStarted,
  onRename,
  projects,
  rowLabel,
  swimlaneId,
}: {
  canMoveDown: boolean;
  canMoveUp: boolean;
  columns: WorkspaceFileV1["columns"];
  isDefault: boolean;
  label: string;
  onDelete: () => void;
  onMoveProjectDown: (project: Project) => void;
  onMoveProjectLeft: (project: Project) => void;
  onMoveProjectRight: (project: Project) => void;
  onMoveProjectSwimlaneDown: (project: Project) => void;
  onMoveProjectSwimlaneUp: (project: Project) => void;
  onKeyboardMove: (projectId: string) => void;
  draggedProjectId: string | null;
  dragOverTarget: BoardDropTarget | null;
  draggedSwimlaneId: string | null;
  dragOverSwimlaneId: string | null;
  onMoveProjectUp: (project: Project) => void;
  onMoveDown: () => void;
  onMoveUp: () => void;
  onOpenProject: (projectId: string) => void;
  onProjectDragStarted: (projectId: string, event: React.PointerEvent) => void;
  onSwimlaneDragStarted: (
    swimlaneId: string,
    event: React.PointerEvent,
  ) => void;
  onRename: () => void;
  projects: Project[];
  rowLabel: string;
  swimlaneId: string;
}) {
  return (
    <>
      <div
        aria-label={rowLabel}
        className={[
          "swimlane-heading",
          "structure-draggable",
          draggedSwimlaneId === swimlaneId ? "structure-dragging" : "",
          dragOverSwimlaneId === swimlaneId ? "structure-drop-target" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        data-swimlane-heading-id={swimlaneId}
        onPointerDown={(event) => onSwimlaneDragStarted(swimlaneId, event)}
        role="rowheader"
      >
        <div className="header-actions swimlane-actions">
          <div className="swimlane-action-row">
            <button
              aria-label={`Move ${rowLabel} up`}
              disabled={!canMoveUp}
              onClick={onMoveUp}
              type="button"
            >
              ^
            </button>
            <button
              aria-label={`Move ${rowLabel} down`}
              disabled={!canMoveDown}
              onClick={onMoveDown}
              type="button"
            >
              v
            </button>
          </div>
          <div className="swimlane-action-row">
            <button aria-label={`Rename ${rowLabel}`} onClick={onRename} type="button">
              Edit
            </button>
            <button
              aria-label={`Delete ${rowLabel}`}
              disabled={isDefault}
              onClick={onDelete}
              type="button"
            >
              Del
            </button>
          </div>
        </div>
        <span className="swimlane-label">{label}</span>
      </div>
      {columns.map((column) => (
        <div
          className={
            dragOverTarget?.kind === "cell" &&
            dragOverTarget.columnId === column.id &&
            dragOverTarget.swimlaneId === swimlaneId
              ? "board-cell board-cell-drop-target"
              : "board-cell"
          }
          key={`${label}-${column.id}`}
          role="cell"
          aria-label={`${label}, ${column.label}`}
          data-board-cell="true"
          data-column-id={column.id}
          data-swimlane-id={swimlaneId}
        >
          {(() => {
            const groupedProjects = projects
              .filter(
              (project) =>
                project.locationId === column.id &&
                project.swimlaneId === swimlaneId,
              )
              .sort((left, right) => left.order - right.order);
            const draggedProjectIndex = groupedProjects.findIndex(
              (project) => project.id === draggedProjectId,
            );
            const dropInsertionIndex =
              dragOverTarget?.columnId === column.id &&
              dragOverTarget.swimlaneId === swimlaneId
                ? dragOverTarget.insertionIndex
                : null;
            const displayDropInsertionIndex =
              dropInsertionIndex !== null &&
              draggedProjectIndex >= 0 &&
              dropInsertionIndex > draggedProjectIndex
                ? dropInsertionIndex + 1
                : dropInsertionIndex;

            return (
              <>
                {groupedProjects.map((project, projectIndex) => (
                  <Fragment key={project.id}>
                    {displayDropInsertionIndex === projectIndex ? (
                      <div
                        aria-hidden="true"
                        className="card-drop-indicator"
                      />
                    ) : null}
                    <ProjectCard
                  canMoveDown={projectIndex < groupedProjects.length - 1}
                  canMoveLeft={columns.findIndex((candidate) => candidate.id === column.id) > 0}
                  canMoveRight={
                    columns.findIndex((candidate) => candidate.id === column.id) <
                    columns.length - 1
                  }
                  canMoveUp={projectIndex > 0}
                  dragState={
                    draggedProjectId === project.id
                      ? "dragging"
                      : null
                  }
                  onKeyboardMove={() => onKeyboardMove(project.id)}
                  onDragStarted={(event) =>
                    onProjectDragStarted(project.id, event)
                  }
                  onMoveDown={onMoveProjectDown}
                  onMoveLeft={onMoveProjectLeft}
                  onMoveRight={onMoveProjectRight}
                  onMoveSwimlaneDown={onMoveProjectSwimlaneDown}
                  onMoveSwimlaneUp={onMoveProjectSwimlaneUp}
                  onMoveUp={onMoveProjectUp}
                  onOpenProject={onOpenProject}
                  project={project}
                />
                  </Fragment>
                ))}
                {displayDropInsertionIndex === groupedProjects.length ? (
                  <div aria-hidden="true" className="card-drop-indicator" />
                ) : null}
              </>
            );
          })()}
        </div>
      ))}
    </>
  );
}

export function ProjectCard({
  canMoveDown = true,
  canMoveLeft = true,
  canMoveRight = true,
  canMoveUp = true,
  dragState = null,
  onDragStarted,
  onMoveDown,
  onMoveLeft,
  onMoveRight,
  onMoveSwimlaneDown,
  onMoveSwimlaneUp,
  onKeyboardMove,
  onMoveUp,
  onOpenProject,
  project,
}: {
  canMoveDown?: boolean;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  canMoveUp?: boolean;
  dragState?: "dragging" | "drop-target" | null;
  onDragStarted?: (event: React.PointerEvent) => void;
  onMoveDown?: (project: Project) => void;
  onMoveLeft?: (project: Project) => void;
  onMoveRight?: (project: Project) => void;
  onMoveSwimlaneDown?: (project: Project) => void;
  onMoveSwimlaneUp?: (project: Project) => void;
  onKeyboardMove?: () => void;
  onMoveUp?: (project: Project) => void;
  onOpenProject: (projectId: string) => void;
  project: Project;
}) {
  const completedChecklistItems = project.checklist.filter(
    (item) => item.completed,
  ).length;

  return (
    <article
      data-project-card-id={project.id}
      className={[
        "project-card",
        onDragStarted ? "project-card-draggable" : "",
        dragState === "dragging" ? "project-card-dragging" : "",
        dragState === "drop-target" ? "project-card-drop-target" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={() => onOpenProject(project.id)}
      onPointerDown={onDragStarted}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }

        if (event.altKey && event.key === "ArrowUp") {
          event.preventDefault();
          onKeyboardMove?.();
          onMoveSwimlaneUp?.(project);
          return;
        }

        if (event.altKey && event.key === "ArrowDown") {
          event.preventDefault();
          onKeyboardMove?.();
          onMoveSwimlaneDown?.(project);
          return;
        }

        if (event.key === "ArrowLeft") {
          event.preventDefault();
          onKeyboardMove?.();
          onMoveLeft?.(project);
          return;
        }

        if (event.key === "ArrowRight") {
          event.preventDefault();
          onKeyboardMove?.();
          onMoveRight?.(project);
          return;
        }

        if (event.key === "ArrowUp") {
          event.preventDefault();
          onKeyboardMove?.();
          onMoveUp?.(project);
          return;
        }

        if (event.key === "ArrowDown") {
          event.preventDefault();
          onKeyboardMove?.();
          onMoveDown?.(project);
          return;
        }

        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpenProject(project.id);
        }
      }}
      role="button"
      tabIndex={0}
    >
      {onMoveLeft || onMoveRight || onMoveUp || onMoveDown ? (
        <div className="card-actions" onClick={(event) => event.stopPropagation()}>
          <button
            aria-label={`Move ${project.title} left`}
            disabled={!onMoveLeft || !canMoveLeft}
            onClick={() => onMoveLeft?.(project)}
            type="button"
          >
            &lt;
          </button>
          <button
            aria-label={`Move ${project.title} right`}
            disabled={!onMoveRight || !canMoveRight}
            onClick={() => onMoveRight?.(project)}
            type="button"
          >
            &gt;
          </button>
          <button
            aria-label={`Move ${project.title} up`}
            disabled={!onMoveUp || !canMoveUp}
            onClick={() => onMoveUp?.(project)}
            type="button"
          >
            ^
          </button>
          <button
            aria-label={`Move ${project.title} down`}
            disabled={!onMoveDown || !canMoveDown}
            onClick={() => onMoveDown?.(project)}
            type="button"
          >
            v
          </button>
        </div>
      ) : null}
      <div className="card-content">
        <h3>{project.title}</h3>
        {project.description ? <p>{project.description}</p> : null}
      </div>

      <div className="card-footer">
        <div className="card-meta-row">
          {project.priority ? (
            <span className={`card-meta priority-${project.priority.toLowerCase()}`}>
              {project.priority}
            </span>
          ) : null}
          {project.dueDate ? <span className="card-meta">{project.dueDate}</span> : null}
          {project.blockerProjectIds.length > 0 ? (
            <span className="card-meta">Blocked</span>
          ) : null}
          {project.checklist.length > 0 ? (
            <span className="card-meta">
              {completedChecklistItems}/{project.checklist.length}
            </span>
          ) : null}
        </div>

        {project.tags.length > 0 ? (
          <div className="tag-row" aria-label="Tags">
            {project.tags.map((tag) => (
              <span className="tag" key={tag}>
                {tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function moveArrayItem<T>(items: T[], sourceIndex: number, targetIndex: number) {
  const nextItems = [...items];
  const [movedItem] = nextItems.splice(sourceIndex, 1);
  nextItems.splice(targetIndex, 0, movedItem);
  return nextItems;
}

function clearTextSelection() {
  window.getSelection()?.removeAllRanges();
}

function getAutomaticStartDateUpdate(
  project: Project,
  sourceLocationId: string,
  targetLocationId: string,
  columns: WorkspaceFileV1["columns"],
): Partial<Project> {
  const firstColumn = columns[0];

  if (
    !firstColumn ||
    sourceLocationId !== firstColumn.id ||
    targetLocationId === firstColumn.id ||
    project.startDate
  ) {
    return {};
  }

  return { startDate: formatLocalDate(new Date()) };
}

function getAutomaticEndDateUpdate(
  project: Project,
  locationId: string,
  columns: WorkspaceFileV1["columns"],
): Partial<Project> {
  const lastColumn = columns[columns.length - 1];

  if (!lastColumn || locationId !== lastColumn.id || project.endDate) {
    return {};
  }

  return { endDate: formatLocalDate(new Date()) };
}

function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function nextProjectOrder(
  projects: Project[],
  locationId: string,
  swimlaneId: string,
) {
  const orders = projects
    .filter(
      (project) =>
        project.locationId === locationId && project.swimlaneId === swimlaneId,
    )
    .map((project) => project.order);

  return orders.length > 0 ? Math.max(...orders) + 1 : 1;
}

function newBrowserId(prefix: string) {
  if ("randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }

  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}
