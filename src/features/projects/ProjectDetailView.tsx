import { useState, type FormEvent } from "react";
import { openPath } from "@tauri-apps/plugin-opener";
import { saveWorkspace } from "../../lib/api";
import {
  type Priority,
  type Project,
  type WorkspaceFileV1,
} from "../../types/workspace";

const priorityOptions: Priority[] = ["P0", "P1", "P2", "P3", "P4"];

type ProjectDetailViewProps = {
  onBack: () => void;
  onWorkspaceChanged: (workspace: WorkspaceFileV1) => void;
  project: Project;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function ProjectDetailView({
  onBack,
  onWorkspaceChanged,
  project,
  workspace,
  workspacePath,
}: ProjectDetailViewProps) {
  const [title, setTitle] = useState(project.title);
  const [description, setDescription] = useState(project.description);
  const [dueDate, setDueDate] = useState(project.dueDate ?? "");
  const [priority, setPriority] = useState<Priority | "">(
    project.priority ?? "",
  );
  const [tags, setTags] = useState(project.tags.join(", "));
  const [status, setStatus] = useState("Project loaded.");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim()) {
      setStatus("Project title is required.");
      return;
    }

    setIsSaving(true);
    setStatus("Saving project...");

    const updatedWorkspace = {
      ...workspace,
      projects: workspace.projects.map((workspaceProject) =>
        workspaceProject.id === project.id
          ? {
              ...workspaceProject,
              title: title.trim(),
              description,
              dueDate: dueDate || null,
              priority: priority || null,
              tags: parseTags(tags),
              updatedAt: new Date().toISOString(),
            }
          : workspaceProject,
      ),
      updatedAt: new Date().toISOString(),
    };

    try {
      await saveWorkspace(workspacePath, updatedWorkspace);
      onWorkspaceChanged(updatedWorkspace);
      setStatus("Project saved.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to save project.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleOpenFolder() {
    try {
      await openPath(`${workspacePath}/${project.directoryName}`);
      setStatus("Project folder opened.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to open project folder.",
      );
    }
  }

  return (
    <section className="content-view" aria-labelledby="project-detail-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Project</p>
          <h2 id="project-detail-heading">{project.title}</h2>
        </div>
        <button className="secondary-button" onClick={onBack} type="button">
          Back
        </button>
      </div>

      <form className="editor-form" onSubmit={handleSubmit}>
        <label className="field">
          <span>Title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
          />
        </label>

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

        <label className="field">
          <span>Tags</span>
          <input
            value={tags}
            onChange={(event) => setTags(event.currentTarget.value)}
          />
        </label>

        <div className="editor-actions">
          <button
            className="secondary-button"
            onClick={handleOpenFolder}
            type="button"
          >
            Open Folder
          </button>
          <button className="primary-button" disabled={isSaving} type="submit">
            {isSaving ? "Saving..." : "Save Project"}
          </button>
        </div>

        <p className="status-line" role="status">
          {status}
        </p>
      </form>
    </section>
  );
}

function parseTags(tags: string) {
  return tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}
