import { type Project, type WorkspaceFileV1 } from "../../types/workspace";
import { ProjectCard } from "../board/BoardPreview";

type ProjectListViewProps = {
  description: string;
  emptyMessage: string;
  eyebrow: string;
  onOpenProject: (projectId: string) => void;
  projects: Project[];
  title: string;
};

export function ProjectListView({
  description,
  emptyMessage,
  eyebrow,
  onOpenProject,
  projects,
  title,
}: ProjectListViewProps) {
  return (
    <section className="content-view" aria-labelledby={`${eyebrow}-heading`}>
      <div className="view-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={`${eyebrow}-heading`}>{title}</h2>
        </div>
      </div>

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
