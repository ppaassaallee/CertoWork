import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { NativeSelect } from "./ui/NativeSelect";
import { useLocale } from "../lib/useLocale";
import { localize } from "../lib/localize";
import {
  CLASSIFICATION_MAX_LENGTH, PROJECT_CLASSIFICATION_FIELDS,
  classificationFieldLabel, classificationKey, classificationOptions, classificationPatch,
  type ClassifiedProject, type ClassificationField,
} from "../lib/projectClassification";

const CUSTOM = "__custom__";

export function ProjectClassificationEditor({ projects, project, disabled, onApply }: {
  projects: readonly ClassifiedProject[];
  project?: ClassifiedProject;
  disabled?: boolean;
  onApply: (field: ClassificationField, patch: Record<string, unknown>) => Promise<void> | void;
}) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const [field, setField] = useState<ClassificationField>("project_type");
  const [choice, setChoice] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const inputId = useId();
  const catalog = project ? [...projects, project] : projects;
  const options = classificationOptions(catalog, field, tr);
  const current = choice || (project ? classificationKey(project, field) : "");
  const existing = options.find((option) => option.id === current);
  const raw = current === CUSTOM ? draft.trim() : existing?.value;

  async function save() {
    if (raw === undefined || (current === CUSTOM && !raw)) return;
    setBusy(true);
    setNotice(null);
    try {
      await onApply(field, classificationPatch(field, raw, catalog));
      setChoice("");
      setDraft("");
      if (project) setNotice({ error: false, text: tr("Classification saved.", "Clasificación guardada.") });
    } catch {
      setNotice({ error: true, text: tr("Couldn’t save the classification. Try again.", "No se pudo guardar la clasificación. Inténtalo de nuevo.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="do-project-classification-editor" role="group" aria-label={tr("Project classification", "Clasificación del proyecto")}>
      <NativeSelect aria-label={tr("Classification field", "Campo de clasificación")} disabled={disabled || busy}
        value={field} onChange={(event) => {
          setField(event.target.value as ClassificationField);
          setChoice("");
          setDraft("");
          setNotice(null);
        }}>
        {PROJECT_CLASSIFICATION_FIELDS.map((id) => <option key={id} value={id}>{classificationFieldLabel(id, tr)}</option>)}
      </NativeSelect>
      <NativeSelect aria-label={classificationFieldLabel(field, tr)} disabled={disabled || busy} value={current}
        onChange={(event) => { setChoice(event.target.value); setNotice(null); }}>
        {!project && <option value="" disabled>{tr("Choose a value", "Elige un valor")}</option>}
        {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        <option value={CUSTOM}>{tr("Enter a new value…", "Escribir un valor nuevo…")}</option>
      </NativeSelect>
      {current === CUSTOM && <>
        <label className="sr-only" htmlFor={inputId}>{tr("New classification value", "Nuevo valor de clasificación")}</label>
        <input disabled={disabled || busy} id={inputId} maxLength={CLASSIFICATION_MAX_LENGTH}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={tr("New value", "Nuevo valor")} value={draft} />
      </>}
      <button disabled={disabled || busy || !choice || raw === undefined || (current === CUSTOM && !raw)}
        onClick={() => void save()} type="button">
        {busy ? tr("Saving…", "Guardando…") : tr("Apply", "Aplicar")}
      </button>
      {notice && <span role={notice.error ? "alert" : "status"}>{notice.text}</span>}
    </div>
  );
}

export function ProjectClassificationDialog({ onClose, ...props }: ComponentProps<typeof ProjectClassificationEditor> & {
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
  }, []);
  return (
    <dialog aria-labelledby={heading} className="do-project-classification-dialog" onClose={onClose} ref={dialog}>
      <h2 id={heading}>{tr("Classify project", "Clasificar proyecto")}</h2>
      <p>{tr("Work items inherit these values from the project.", "Los ítems heredan estos valores del proyecto.")}</p>
      <ProjectClassificationEditor {...props} />
      <form method="dialog"><button className="do-button" type="submit">{tr("Close", "Cerrar")}</button></form>
    </dialog>
  );
}
