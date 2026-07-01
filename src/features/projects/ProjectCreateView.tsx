import { useState, type FormEvent } from "react";
import { createProject, type RenamedDirectoryCandidate } from "../../lib/api";
import { type Priority, type WorkspaceFileV1 } from "../../types/workspace";

const priorityOptions: Priority[] = ["P1", "P2", "P3", "P4"];

type ProjectCreateViewProps = {
  onCancel: () => void;
  onDiscoveredDirectoriesChanged: (directories: string[]) => void;
  onMissingProjectDirectoryIdsChanged: (projectIds: string[]) => void;
  onRenamedDirectoryCandidatesChanged: (
    candidates: RenamedDirectoryCandidate[],
  ) => void;
  onProjectCreated: (workspace: WorkspaceFileV1) => void;
  workspace: WorkspaceFileV1;
  workspacePath: string;
};

export function ProjectCreateView({
  onCancel,
  onDiscoveredDirectoriesChanged,
  onMissingProjectDirectoryIdsChanged,
  onRenamedDirectoryCandidatesChanged,
  onProjectCreated,
  workspace,
  workspacePath,
}: ProjectCreateViewProps) {
  const defaultSwimlaneId =
    workspace.swimlanes.find((swimlane) => swimlane.isDefault)?.id ??
    workspace.swimlanes[0]?.id ??
    "";
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [swimlaneId, setSwimlaneId] = useState(defaultSwimlaneId);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Priority | "">("");
  const [tags, setTags] = useState("");
  const [status, setStatus] = useState("Project title is required.");
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!title.trim()) {
      setStatus("Project title is required.");
      return;
    }

    setIsSaving(true);
    setStatus("Creating project...");

    try {
      const result = await createProject(workspacePath, {
        title,
        description,
        swimlaneId: swimlaneId || null,
        startDate: startDate || null,
        endDate: endDate || null,
        dueDate: dueDate || null,
        priority: priority || null,
        tags: parseTags(tags),
      });
      onProjectCreated(result.workspace);
      onDiscoveredDirectoriesChanged(result.discoveredDirectories);
      onMissingProjectDirectoryIdsChanged(result.missingProjectDirectoryIds);
      onRenamedDirectoryCandidatesChanged(result.renamedDirectoryCandidates);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to create project.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="content-view" aria-labelledby="create-project-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Project</p>
          <h2 id="create-project-heading">Create project</h2>
        </div>
      </div>

      <form className="editor-form" onSubmit={handleSubmit}>
        <label className="field">
          <span>Title</span>
          <input
            autoFocus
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

        <label className="field">
          <span>Swimlane</span>
          <select
            disabled={workspace.swimlanes.length === 0}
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

        <label className="field">
          <span>Tags</span>
          <input
            placeholder="client, website, research"
            value={tags}
            onChange={(event) => setTags(event.currentTarget.value)}
          />
        </label>

        <div className="editor-actions">
          <button
            className="secondary-button"
            onClick={onCancel}
            type="button"
          >
            Cancel
          </button>
          <button className="primary-button" disabled={isSaving} type="submit">
            {isSaving ? "Creating..." : "Create Project"}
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
