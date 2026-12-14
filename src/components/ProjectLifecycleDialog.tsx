import { useEffect, useId, useRef, useState } from "react";
import { NativeSelect } from "./ui/NativeSelect";
import { useLocale } from "../lib/useLocale";
import { localize } from "../lib/localize";

export type ProjectLifecycleChoice = "archive_items" | "move_items" | "keep_open";
export type ProjectLifecyclePreview = { version: string; openCount: number; linkedCount: number; };
export type ProjectLifecycleRequest = {
  workspaceId: string;
  projectIds: string[];
  operation: "archive" | "delete";
};

export function ProjectLifecycleDialog({
  operation, names, preview, destinations, onCancel, onApply, onRefresh, busy, stale, error,
}: {
  operation: ProjectLifecycleRequest["operation"];
  names: string[];
  preview: ProjectLifecyclePreview;
  destinations: { id: string; name: string }[];
  onCancel: () => void;
  onApply: (disposition: ProjectLifecycleChoice, destinationId?: string) => void;
  onRefresh: () => void;
  busy: boolean;
  stale: boolean;
  error: string;
}) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const [choice, setChoice] = useState<ProjectLifecycleChoice | "">("");
  const [destinationId, setDestinationId] = useState("");
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  const archive = operation === "archive";
  const label = archive ? tr("Archive projects", "Archivar proyectos") : tr("Move to Deleted", "Mover a Eliminados");
  const move = choice === "move_items";
  const choiceReady = !preview.openCount || Boolean(choice);
  const validDestination = !move || destinations.some((destination) => destination.id === destinationId);

  return <dialog
    aria-labelledby={id}
    className="do-project-classification-dialog"
    data-testid="project-lifecycle-dialog"
    onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}
    ref={dialog}
  >
    <h2 id={id}>{label}</h2>
    <p><strong>{names.length === 1 ? names[0] : tr(`${names.length} selected projects`, `${names.length} proyectos seleccionados`)}</strong>
      {" · "}{tr(`${preview.openCount} open / ${preview.linkedCount} linked items`, `${preview.openCount} abiertos / ${preview.linkedCount} vinculados`)}</p>
    {preview.openCount > 0 && <fieldset disabled={busy || stale} className="cw-destructive-options">
      <legend>{tr("What should happen to the open items?", "¿Qué debe pasar con los ítems abiertos?")}</legend>
      {([
        ["archive_items", tr("Archive open items", "Archivar ítems abiertos"),
          tr("Preserve their content and history without marking them done.", "Conserva su contenido e historial sin marcarlos como terminados.")],
        ["move_items", tr("Move open work to another project", "Mover trabajo abierto a otro proyecto"),
          tr("Move each complete hierarchy and retain each item's status. Project-visible items inherit access from the destination.", "Mueve cada jerarquía completa y conserva sus estados. Los ítems visibles al proyecto heredan el acceso del destino.")],
        ["keep_open", tr("Keep items open", "Dejar ítems abiertos"), archive
          ? tr("Keep them in the archived project. In My Work they appear only with Show archived projects.", "Se quedan en el proyecto archivado. En Mi trabajo aparecen solo al mostrar proyectos archivados.")
          : tr("Unlink the items so open work stays in No project (Inbox).", "Desvincula los ítems para que el trabajo abierto quede en Sin proyecto (Entrada).")],
      ] as const).map(([value, title, detail]) => <label className="cw-destructive-option" key={value}>
        <input checked={choice === value} disabled={value === "move_items" && !destinations.length}
          name={id} onChange={() => setChoice(value)} type="radio" value={value} />
        <span><strong>{title}</strong><small>{detail}</small></span>
      </label>)}
      {move && <label>
        {tr("Destination project", "Proyecto de destino")}{" "}
        <NativeSelect onChange={(event) => setDestinationId(event.target.value)} value={destinationId}>
          <option value="">{tr("Choose a project", "Elige un proyecto")}</option>
          {destinations.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </NativeSelect>
      </label>}
    </fieldset>}
    {!archive && <p>{tr(
      "The project is restorable for 30 days. Items not moved are unlinked, not deleted. Restoring the project will not relink them.",
      "El proyecto se puede restaurar durante 30 días. Los ítems que no se mueven se desvinculan, no se eliminan. Restaurar el proyecto no los volverá a vincular.",
    )}</p>}
    {error && <p role="alert">{error}</p>}
    <div className="cw-destructive-actions">
      <button className="do-button" disabled={busy} onClick={onCancel} type="button">{tr("Cancel", "Cancelar")}</button>
      {stale ? <button className="do-button" disabled={busy} onClick={onRefresh} type="button">{tr("Review again", "Revisar de nuevo")}</button>
        : <button className="do-button" disabled={busy || !choiceReady || !validDestination} onClick={() => onApply(choice || "keep_open", move ? destinationId : undefined)} type="button">
          {busy ? tr("Saving…", "Guardando…") : label}
        </button>}
    </div>
  </dialog>;
}
