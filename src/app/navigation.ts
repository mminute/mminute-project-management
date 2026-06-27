export type AppView =
  | "board"
  | "search"
  | "icebox"
  | "archive"
  | "workspace"
  | "help"
  | "createProject"
  | "projectDetail";

export type NavigationItem = {
  id: Exclude<AppView, "createProject" | "projectDetail">;
  label: string;
};

export const navigationItems: NavigationItem[] = [
  { id: "board", label: "Board" },
  { id: "search", label: "Search" },
  { id: "icebox", label: "Icebox" },
  { id: "archive", label: "Archive" },
  { id: "workspace", label: "Workspace" },
  { id: "help", label: "Help" },
];
