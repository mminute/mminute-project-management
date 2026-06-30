export type Priority = "P0" | "P1" | "P2" | "P3" | "P4";

export type ColumnLocation = {
  id: string;
  label: string;
};

export type SystemLocation = {
  id: "icebox" | "archive";
  role: "icebox" | "archive";
  label: string;
};

export type Swimlane = {
  id: string;
  label: string;
  isDefault: boolean;
};

export type ChecklistItem = {
  id: string;
  title: string;
  completed: boolean;
};

export type Project = {
  id: string;
  title: string;
  description: string;
  directoryName: string;
  locationId: string;
  swimlaneId: string;
  order: number;
  priority: Priority | null;
  startDate: string | null;
  endDate: string | null;
  dueDate: string | null;
  tags: string[];
  checklist: ChecklistItem[];
  blockerProjectIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type IgnoredProjectDirectory = {
  directoryName: string;
  markerProjectId?: string;
  ignoredAt: string;
};

export type WorkspaceFileV1 = {
  schemaVersion: 1;
  workspaceId: string;
  workspaceName: string;
  columns: ColumnLocation[];
  systemLocations: SystemLocation[];
  swimlanes: Swimlane[];
  projects: Project[];
  ignoredProjectDirectories: IgnoredProjectDirectory[];
  updatedAt: string;
};

export type RecentWorkspace = {
  path: string;
  label: string;
  lastOpenedAt: string;
};
