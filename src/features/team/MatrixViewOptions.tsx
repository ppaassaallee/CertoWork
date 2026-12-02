import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { NativeSelect } from "../../components/ui/NativeSelect";
import { orderMatrix, type MatrixLayout } from "./model";

type Translate = (..._args: [string, string]) => string;
type Entry = { id: string; name?: string; title?: string };
const empty = { order: [], hidden: [] };

export function useMatrixLayout(key: string) {
  const [layout, setLayout] = useState<MatrixLayout>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return {
        order: Array.isArray(value?.order)
          ? value.order.filter((id: unknown) => typeof id === "string")
          : [],
        hidden: Array.isArray(value?.hidden)
          ? value.hidden.filter((id: unknown) => typeof id === "string")
          : [],
      };
    } catch {
      return empty;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(layout));
    } catch {
      /* Preferences are optional. */
    }
  }, [key, layout]);
  return [layout, setLayout] as const;
}

export function MatrixAxisOptions({
  label,
  rows,
  layout,
  update,
  tr,
}: {
  label: string;
  rows: Entry[];
  layout: MatrixLayout;
  update: Dispatch<SetStateAction<MatrixLayout>>;
  tr: Translate;
}) {
  const [selected, setSelected] = useState("");
  const ordered = orderMatrix(rows, layout);
  const index = ordered.findIndex((row) => row.id === selected);
  const id = ordered[index]?.id;
  const hidden = layout.hidden.includes(selected);
  const move = (direction: -1 | 1) => {
    if (!id || !ordered[index + direction]) return;
    const ids = ordered.map((row) => row.id);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    update((previous) => ({ ...previous, order: ids }));
  };
  return (
    <fieldset className="tw-axis">
      <legend>{label}</legend>
      <NativeSelect
        aria-label={label}
        value={id || ""}
        onChange={(event) => setSelected(event.target.value)}
      >
        <option value="">{tr("Choose…", "Selecciona…")}</option>
        {ordered.map((row) => (
          <option key={row.id} value={row.id}>
            {row.title || row.name}
            {layout.hidden.includes(row.id) ? tr(" (hidden)", " (oculto)") : ""}
          </option>
        ))}
      </NativeSelect>
      <button
        type="button"
        disabled={!id}
        onClick={() =>
          update((previous) => ({
            ...previous,
            hidden: hidden
              ? previous.hidden.filter((value) => value !== id)
              : [...previous.hidden, selected],
          }))
        }
      >
        {hidden ? tr("Show", "Mostrar") : tr("Hide", "Ocultar")}
      </button>
      <button
        type="button"
        disabled={!id || index === 0}
        onClick={() => move(-1)}
      >
        {tr("Move earlier", "Mover antes")}
      </button>
      <button
        type="button"
        disabled={!id || index === ordered.length - 1}
        onClick={() => move(1)}
      >
        {tr("Move later", "Mover después")}
      </button>
      <button type="button" onClick={() => update(empty)}>
        {tr("Reset", "Restablecer")}
      </button>
    </fieldset>
  );
}
