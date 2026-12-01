import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export function WorkspacePageHeader({
  title, description, actions, className = "",
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`cw-page-heading ${className}`}>
      <div className="cw-page-heading-copy">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="cw-page-heading-actions">{actions}</div>}
    </header>
  );
}

export type WorkspaceViewItem = {
  id: string;
  label: ReactNode;
  testId?: string;
} & ({ to: string; onSelect?: never } | { to?: never; onSelect: () => void });

/** Real links for routes; pressed buttons for local filters and views. */
export function WorkspaceViewNav({
  active, items, label, className = "",
}: {
  active: string;
  items: readonly WorkspaceViewItem[];
  label: string;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={`cw-section-nav ${className}`}>
      {items.map(({ id, label: text, to, onSelect, testId }) =>
        to ? (
          <Link aria-current={active === id ? "page" : undefined} className="cw-section-option" data-testid={testId} key={id} to={to}>
            {text}
          </Link>
        ) : (
          <button aria-pressed={active === id} className="cw-section-option" data-testid={testId} key={id} onClick={onSelect} type="button">
            {text}
          </button>
        ),
      )}
    </nav>
  );
}
