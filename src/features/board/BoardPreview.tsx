import { type Project, type WorkspaceFileV1 } from "../../types/workspace";

type BoardPreviewProps = {
  onCreateProject: () => void;
  onOpenProject: (projectId: string) => void;
  workspace: WorkspaceFileV1;
};

export function BoardPreview({
  onCreateProject,
  onOpenProject,
  workspace,
}: BoardPreviewProps) {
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

      <div
        className="board-grid"
        role="table"
        aria-label="Kanban board"
        style={{
          gridTemplateColumns: `minmax(128px, 0.6fr) repeat(${workspace.columns.length}, minmax(168px, 1fr))`,
        }}
      >
        <div className="board-corner" role="columnheader">
          Swimlane
        </div>
        {workspace.columns.map((column) => (
          <div className="column-heading" key={column.id} role="columnheader">
            {column.label}
          </div>
        ))}

        {workspace.swimlanes.map((swimlane) => (
          <BoardSwimlane
            columns={workspace.columns}
            key={swimlane.id}
            label={getVisibleSwimlaneLabel(swimlane)}
            rowLabel={swimlane.label || "Default swimlane"}
            onOpenProject={onOpenProject}
            projects={workspace.projects}
            swimlaneId={swimlane.id}
          />
        ))}
      </div>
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

function BoardSwimlane({
  columns,
  label,
  onOpenProject,
  projects,
  rowLabel,
  swimlaneId,
}: {
  columns: WorkspaceFileV1["columns"];
  label: string;
  onOpenProject: (projectId: string) => void;
  projects: Project[];
  rowLabel: string;
  swimlaneId: string;
}) {
  return (
    <>
      <div aria-label={rowLabel} className="swimlane-heading" role="rowheader">
        {label}
      </div>
      {columns.map((column) => (
        <div
          className="board-cell"
          key={`${label}-${column.id}`}
          role="cell"
          aria-label={`${label}, ${column.label}`}
        >
          {projects
            .filter(
              (project) =>
                project.locationId === column.id &&
                project.swimlaneId === swimlaneId,
            )
            .sort((left, right) => left.order - right.order)
            .map((project) => (
              <ProjectCard
                key={project.id}
                onOpenProject={onOpenProject}
                project={project}
              />
            ))}
        </div>
      ))}
    </>
  );
}

export function ProjectCard({
  onOpenProject,
  project,
}: {
  onOpenProject: (projectId: string) => void;
  project: Project;
}) {
  const completedChecklistItems = project.checklist.filter(
    (item) => item.completed,
  ).length;

  return (
    <article
      className="project-card"
      onClick={() => onOpenProject(project.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpenProject(project.id);
        }
      }}
      role="button"
      tabIndex={0}
    >
      <div>
        <h3>{project.title}</h3>
        {project.description ? <p>{project.description}</p> : null}
      </div>

      <div className="card-meta-row">
        <span className="card-meta">{project.priority ?? "No priority"}</span>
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
    </article>
  );
}
