import { useMemo } from "react";
import { type Project, type WorkspaceFileV1 } from "../../types/workspace";
import { ProjectCard } from "../board/BoardPreview";

type SearchViewProps = {
  onOpenProject: (projectId: string) => void;
  onQueryChanged: (query: string) => void;
  query: string;
  workspace: WorkspaceFileV1;
};

export function SearchView({
  onOpenProject,
  onQueryChanged,
  query,
  workspace,
}: SearchViewProps) {
  const results = useMemo(
    () => searchProjects(workspace.projects, query),
    [query, workspace.projects],
  );

  return (
    <section className="content-view" aria-labelledby="search-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Search</p>
          <h2 id="search-heading">Find projects</h2>
        </div>
      </div>

      <label className="field search-field">
        <span>Search term</span>
        <input
          autoFocus
          placeholder="Search titles, descriptions, and tags"
          value={query}
          onChange={(event) => onQueryChanged(event.currentTarget.value)}
        />
      </label>

      {query.trim() ? (
        results.length > 0 ? (
          <div className="project-card-grid">
            {results.map((project) => (
              <ProjectCard
                key={project.id}
                onOpenProject={onOpenProject}
                project={project}
              />
            ))}
          </div>
        ) : (
          <p className="empty-state roomy-empty-state">No matching projects.</p>
        )
      ) : (
        <p className="empty-state roomy-empty-state">
          Enter a search term to find projects.
        </p>
      )}
    </section>
  );
}

function searchProjects(projects: Project[], query: string) {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return [];
  }

  return projects
    .map((project) => ({
      project,
      score: scoreProject(project, normalizedQuery),
    }))
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score)
    .map((result) => result.project);
}

function scoreProject(project: Project, normalizedQuery: string) {
  const title = normalizeSearchText(project.title);
  const description = normalizeSearchText(project.description);
  const tags = project.tags.map(normalizeSearchText);

  if (title === normalizedQuery) {
    return 100;
  }

  if (title.includes(normalizedQuery)) {
    return 80;
  }

  if (tags.some((tag) => tag === normalizedQuery)) {
    return 70;
  }

  if (tags.some((tag) => tag.includes(normalizedQuery))) {
    return 60;
  }

  if (description.includes(normalizedQuery)) {
    return 40;
  }

  if (isSubsequence(normalizedQuery, title)) {
    return 25;
  }

  if (tags.some((tag) => isSubsequence(normalizedQuery, tag))) {
    return 20;
  }

  return 0;
}

function normalizeSearchText(value: string) {
  return value.trim().toLocaleLowerCase();
}

function isSubsequence(query: string, candidate: string) {
  let queryIndex = 0;

  for (const character of candidate) {
    if (character === query[queryIndex]) {
      queryIndex += 1;
    }

    if (queryIndex === query.length) {
      return true;
    }
  }

  return false;
}
