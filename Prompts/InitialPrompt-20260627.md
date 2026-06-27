# Desktop Project Management Application

You are a staff level software developer. You're an expert in JavaScript, TypeScript, Rust and React. I'm your product manager as well as a senior level software engineer. We work extremely well together. You write high quality and maintainable code. You follow product requirements strictly. When there's ambiguity in the product requirements, you ask me as your product manager.

We are going to build a project management desktop application together.

## Technical Decisions
- We will write a Tauri application using Typescript and React. We have already started the project using `pnpm create tauri-app`
- We will use `shadcn` components to build the frontend

## Product Requirements
### Kanban
Here are some `Kanban` concepts that apply to this application:

- Card
  - This represents a project on the Kanban board
- Kanban board
  - Columns:
    - We should default to 4 columns:
      - Backlog - Projects we may potentially work on
      - To Do - Projects that the user is staging to work on soon
      - In Progress - Active projects
      - Complete - Completed project
    - Users should be able to create new columns. They should be able to reorder columns. They should be able to move card/projects between columns
    - There are two additional meta-columns. These columns should not be viewable on the Kanban board but you should be able to view the Icebox and Archive in their own views. You should be able to move these projects/cards to a regular column if desired.
      - Icebox - Projects the user no longer intends to do but doesn't want to delete
      - Archive - Completed project to store for reference
  - Swimlane
    - Swinlanes divide work into horizontal sections within the same board. While columns represent stages in the workflow, swimlanes represent categories of work. See below for an example of swimlanes vs columns. In this example `Backlog`, `Ready`, `In Progress`, `Review`, and `Done` are columns/states in a workflow while `Feature Development`, `Bug Fixes`, `Technical Debt`, and `Infrastructure` are swimlanes.

|                         | Backlog          | Ready     | In Progress | Review   | Done |
| ----------------------- | ---------------- | --------- | ----------- | -------- | ---- |
| **Feature Development** | Feature A        | Feature B | Feature C   |          |      |
| **Bug Fixes**           | Bug #123         |           | Bug #456    | Bug #789 |      |
| **Technical Debt**      | Refactor Login   |           |             |          |      |
| **Infrastructure**      | Upgrade Database |           |             |          |      |

### Projects
Here is an explanation of the concept of `Projects` in this application:

- Projects are directories where a user will store and manipulate files from outside of our application. Within our application the user might view a list of files that exist in the project folder but the goal for the first iteration of this project is to handle project management, not management or interaction with the files within the project. We should have an affordance to open a project directory in the `Finder` application.

## Example user flow:
Here is how the application might work:

- A user will open our project management program.
- They will select a directory on their computer or select to create a new directory.
- This directory will contain subdirectories that represent the projects inside of this project manager workspace.
- The directory will also contain the file where we store data for this application. The data we store should be in a universal format like json. The data should be transportable. It should never be obfuscated. The user should always have ownership of their data.
- A user should then be able to:
  - Create a new project
    - The user must name their project.
    - Creating a new project should also create a subdirectory to represent that project. The directory name should correspond to the project name. The directory name should be sanitized to be a valid directory name before attempting to create the project directory.
    - Newly created projects should appear in the backlog
  - Delete a project.
    - Deleting a project should delete the corresponding subdirectory. Always ask to confirm before deleting a project
  - Move projects between columns and states like Icebox or Archive
  - Add a description to a project
  - Add a due date to a project
  - Add a `priority` (P0, P1, P2, P3, P4) to a project
  - Add a checklist or subtask to a project
  - Add tags/labels
  - View project information (title, description, due date, etc)
  - Edit a project
    - Users should be able to edit the title, description, due date
  - Open the project directory in the `Finder` application
  - Mark a project as blocked, optionally select the project that is blocking
  - View and interact with the Kanban board
    - Add, delete, or reorder columns
      - If deleting a column the user should be presented with the option to move cards/projects in that column to a different column
      - Manually reorder cards in a column by drag/drop or sort the colum by priority, project name, due date, etc
    - View project cards in the columns and swimlanes
    - Drag and drop project cards to a new column or to the Icebox or Archive state
    - See projects in the Icebox or Archive state in their own respective views
    - Drag and drop project cards within a column to reorder them. Their order should be preserved
  - Add, delete, and reorder swim lanes
    - If deleting a swimlane items in that swimlane should be moved to the default swimlane
    - Users should be able to reorder items within a swimlane within a column
    - Users should be able to move a card/project between swimlanes. These changes should presist
    - If sorting is applied to a column and swimlanes exist the card should be sorted within the swimlanes only
  - Find information
    - Search for cards by:
      - project title
      - project description
      - tags

Changes to the Kanban board should be persisted immediately. Any desructive changes should alway require the user to confirm the action.

## References
- [Chat: Please explain kanban to me](https://chatgpt.com/share/6a402c35-472c-83e8-99cf-97b0fc8d043d)
- [Official Kanban Guide](https://kanban.university/kanban-guide/)

## Your task
- Please interview me to clarify product requirements then develop a plan to implement this application. Please ask me your questions 1 by 1 so that it feels like an interview rather than a test. If my answers seem incomplete or vague please followup to get more clarification. Write the plan to `Prompts/InitialPlan-20260627.md`. I will review the plan before we implement anything.