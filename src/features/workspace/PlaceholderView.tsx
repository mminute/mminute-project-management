type PlaceholderViewProps = {
  eyebrow: string;
  title: string;
  description: string;
};

export function PlaceholderView({
  eyebrow,
  title,
  description,
}: PlaceholderViewProps) {
  return (
    <section className="content-view" aria-labelledby={`${eyebrow}-heading`}>
      <div className="view-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={`${eyebrow}-heading`}>{title}</h2>
        </div>
      </div>
      <p className="view-description">{description}</p>
    </section>
  );
}
