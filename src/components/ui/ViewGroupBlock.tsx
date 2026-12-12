import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "./Icon";

/** A compact summary stays visible even when the whole block is closed. */
export function ViewGroupBlock({ label, summary, open: controlledOpen, onToggle, children }: {
  label: string;
  summary: string;
  open?: boolean;
  onToggle?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [localOpen, setOpen] = useState(true);
  const open = controlledOpen ?? localOpen;
  const id = useId();
  return (
    <section className="cw-view-group-block" data-testid="view-group-block">
      <h3 className="cw-view-group-title">
        <button aria-controls={id} aria-expanded={open} onClick={() => onToggle ? onToggle(!open) : setOpen(!open)} type="button">
          <ChevronDown aria-hidden="true" size={16} />
          <span className="cw-view-group-name">{label}</span>
          <span className="cw-view-group-summary">{summary}</span>
        </button>
      </h3>
      <div id={id} className="cw-view-group-content" hidden={!open}>
        {open ? children : null}
      </div>
    </section>
  );
}
