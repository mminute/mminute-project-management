const keyboardSections = [
  {
    title: "Cards",
    actions: [
      "Focus a card to expose movement actions.",
      "Move cards left or right across board columns.",
      "Move cards up or down within the current column and swimlane.",
      "Move cards between swimlanes from the card action menu.",
      "Move cards to Icebox or Archive from the card action menu.",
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
