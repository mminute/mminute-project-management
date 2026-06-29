import { useState } from "react";
import { type Project, type WorkspaceFileV1 } from "../../types/workspace";
import { ProjectCard } from "../board/BoardPreview";

type ProjectListViewProps = {
  description: string;
  emptyMessage: string;
  eyebrow: string;
  onLabelChanged?: (label: string) => Promise<void>;
  onOpenProject: (projectId: string) => void;
  projects: Project[];
  title: string;
};

export function ProjectListView({
  description,
  emptyMessage,
  eyebrow,
  onLabelChanged,
  onOpenProject,
  projects,
  title,
}: ProjectListViewProps) {
  const [isEditingLabel, setIsEditingLabel] = useState(false);
  const [draftLabel, setDraftLabel] = useState(title);
  const [status, setStatus] = useState("");
  const [isSavingLabel, setIsSavingLabel] = useState(false);

  async function handleLabelSaved() {
    const nextLabel = draftLabel.trim();
    if (!nextLabel || !onLabelChanged) {
      return;
    }

    setIsSavingLabel(true);
    setStatus("Saving label...");

    try {
      await onLabelChanged(nextLabel);
      setIsEditingLabel(false);
      setStatus("Label saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to save label.");
    } finally {
      setIsSavingLabel(false);
    }
  }

  return (
    <section className="content-view" aria-labelledby={`${eyebrow}-heading`}>
      <div className="view-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={`${eyebrow}-heading`}>{title}</h2>
        </div>
        {onLabelChanged ? (
          <button
            className="secondary-button"
            onClick={() => {
              setDraftLabel(title);
              setIsEditingLabel(true);
            }}
            type="button"
          >
            Rename
          </button>
        ) : null}
      </div>

      {isEditingLabel ? (
        <div className="inline-editor" aria-label={`${eyebrow} label editor`}>
          <input
            aria-label={`${eyebrow} label`}
            value={draftLabel}
            onChange={(event) => setDraftLabel(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void handleLabelSaved();
              }

              if (event.key === "Escape") {
                setIsEditingLabel(false);
              }
            }}
          />
          <button
            className="secondary-button"
            disabled={isSavingLabel}
            onClick={() => setIsEditingLabel(false)}
            type="button"
          >
            Cancel
          </button>
          <button
            className="primary-button"
            disabled={isSavingLabel || !draftLabel.trim()}
            onClick={() => void handleLabelSaved()}
            type="button"
          >
            Save
          </button>
        </div>
      ) : null}

      <p className="view-description">{description}</p>

      {projects.length > 0 ? (
        <div className="project-card-grid">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              onOpenProject={onOpenProject}
              project={project}
            />
          ))}
        </div>
      ) : (
        <p className="empty-state roomy-empty-state">{emptyMessage}</p>
      )}

      {status ? (
        <p className="status-line" role="status">
          {status}
        </p>
      ) : null}
    </section>
  );
}

export function getSystemLocationProjects(
  workspace: WorkspaceFileV1,
  systemLocationId: string,
) {
  return workspace.projects
    .filter((project) => project.locationId === systemLocationId)
    .sort((left, right) => left.order - right.order);
}
