const keyboardSections = [
  {
    title: "Cards",
    actions: [
      "Focus a card and use the arrow keys to move it across columns or within a swimlane.",
      "Hold Option and press Up or Down to move a card between swimlanes.",
      "Press Enter or Space to open the project detail view.",
    ],
  },
  {
    title: "Board structure",
    actions: [
      "Use column controls to rename, reorder, add, or delete columns.",
      "Use swimlane controls to rename, reorder, add, or delete swimlanes.",
      "Deleting a column or swimlane will ask where affected projects should move.",
    ],
  },
];

export function HelpView() {
  return (
    <section className="content-view" aria-labelledby="help-heading">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Help</p>
          <h2 id="help-heading">Keyboard navigation</h2>
        </div>
      </div>

      <div className="instruction-list">
        {keyboardSections.map((section) => (
          <section className="instruction-section" key={section.title}>
            <h3>{section.title}</h3>
            <ul>
              {section.actions.map((action) => (
                <li key={action}>{action}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
