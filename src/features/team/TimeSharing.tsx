import { useMemo, useState } from "react";
import { reportingToday } from "./reportingCalendar";
import { useLocale } from "../../lib/useLocale";
import { localize } from "../../lib/localize";
import { NativeSelect } from "../../components/ui/NativeSelect";
import { timeStore, type PageCursor } from "../../lib/time/storage";
import {
  teamCoordination,
  validTimeRange,
  SUBMISSION_MAX,
  type SubmittedRow,
} from "../../lib/team/coordination";
import {
  durationLabel,
  weekDates,
  type TimeTarget,
} from "../time/model";
import type { Person } from "./model";

const displayText = (value: unknown) =>
  typeof value === "string" ? value : "";

export function TimeSharing({
  workspaceId,
  userId,
  owner,
  people,
  authors,
  projects,
  repository,
  readTime = timeStore,
  purpose,
}: {
  workspaceId: string;
  userId: string;
  owner: boolean;
  people: Person[];
  authors: Person[];
  projects: TimeTarget[];
  repository?: ReturnType<typeof teamCoordination>;
  purpose?: "personal" | "review";
  readTime?: (
    ..._args: [string, string]
  ) => Pick<ReturnType<typeof timeStore>, "sheets" | "loadWeek">;
}) {
  const locale = useLocale();
  const tr = (en: string, es: string) => localize(locale, en, es);
  const service = useMemo(
    () => repository || teamCoordination(workspaceId),
    [workspaceId, repository],
  );
  const [mode, setMode] = useState<"send" | "inbox" | "review" | null>(null);
  const [from, setFrom] = useState(() => weekDates(reportingToday())[0]);
  const [to, setTo] = useState(() => weekDates(reportingToday())[6]);
  const [person, setPerson] = useState("");
  const [sheet, setSheet] = useState("");
  const [sheets, setSheets] = useState<{ id: string; name: string }[]>([]);
  const [preview, setPreview] = useState<SubmittedRow[] | null>(null);
  const [submissionId, setSubmissionId] = useState("");
  const [cursor, setCursor] = useState<PageCursor>();
  const [more, setMore] = useState(false);
  const [inbox, setInbox] = useState<
    Awaited<ReturnType<typeof service.inbox>>["rows"]
  >([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const clear = () => {
    setPreview(null);
    setCursor(undefined);
    setMore(false);
    setNotice("");
    setSubmissionId("");
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setNotice("");
    try {
      await action();
    } catch {
      setNotice(
        tr(
          "The operation could not be confirmed. Try loading again. If you were sending, ask the recipient to check Received before retrying.",
          "No se pudo confirmar la operación. Vuelve a cargar. Si estabas enviando, pide al destinatario que revise Recibidas antes de reintentar.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  const open = (next: "send" | "inbox" | "review") => {
    clear();
    setPerson("");
    setSheet("");
    setSheets([]);
    setInbox([]);
    setMode(next);
    if (next === "inbox")
      void run(async () => {
        const result = await service.inbox(userId);
        setInbox(result.rows);
        setCursor(result.cursor);
        setMore(result.more);
      });
    if (next === "send")
      void run(async () =>
        setSheets(await readTime(workspaceId, userId).sheets()),
      );
  };
  const load = async (append = false) => {
    if (!validTimeRange(from, to) || (!person && mode === "review")) return;
    const repo = readTime(workspaceId, mode === "review" ? person : userId);
    const labels = mode === "review" ? await repo.sheets() : sheets;
    let position = append ? cursor : undefined;
    const rows: SubmittedRow[] = [];
    let remaining = false;
    let scannedPages = 0;
    do {
      const page = await repo.loadWeek(from, to, position, true);
      position = page.cursor;
      remaining = page.more;
      for (const row of page.rows.filter(
        (row) => !sheet || sheet === row.sheetId,
      )) {
        const project = projects.find((p) => p.id === row.projectId);
        rows.push({
          date: row.date,
          description: row.description,
          minutes: row.minutes,
          billable: row.billable,
          project: project?.title || project?.name || "",
          sheet: labels.find((s) => s.id === row.sheetId)?.name || "",
        });
      }
      if (mode === "send" && rows.length > SUBMISSION_MAX) {
        setPreview(null);
        setNotice(
          tr(
            "Choose a shorter date range or a single sheet. A submission can hold up to 50 entries.",
            "Elige menos fechas o una sola hoja. Cada envío admite hasta 50 registros.",
          ),
        );
        return;
      }
      if (mode === "send" && ++scannedPages === 10 && remaining) {
        setPreview(null);
        setNotice(
          tr(
            "Too many records to scan. Choose a shorter period.",
            "Hay demasiados registros para revisar. Elige un período más corto.",
          ),
        );
        return;
      }
    } while (mode === "send" && remaining);
    setPreview((old) => (append ? [...(old || []), ...rows] : rows));
    setCursor(position);
    setMore(remaining);
    if (mode === "send") setSubmissionId(crypto.randomUUID());
  };
  const table = (rows: SubmittedRow[]) => (
    <div className="tw-matrix-scroll">
      <table className="tw-matrix">
        <thead>
          <tr>
            {[
              tr("Date", "Fecha"),
              tr("Work", "Trabajo"),
              tr("Project / sheet", "Proyecto / hoja"),
              tr("Hours", "Horas"),
            ].map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              <td>{displayText(row?.date)}</td>
              <td>{displayText(row?.description)}</td>
              <td>
                {displayText(row?.project)}{" "}
                {displayText(row?.sheet) ? `· ${displayText(row.sheet)}` : ""}
              </td>
              <td>
                {Number.isFinite(row?.minutes)
                  ? durationLabel(row.minutes)
                  : "—"}{" "}
                {row?.billable === true ? tr("· Billable", "· Facturable") : ""}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              {tr("Total shown", "Total mostrado")}
            </th>
            <td>
              {durationLabel(
                rows.reduce(
                  (sum, row) =>
                    sum +
                    (Number.isInteger(row?.minutes) &&
                    row.minutes >= 0 &&
                    row.minutes <= 1440
                      ? row.minutes
                      : 0),
                  0,
                ),
              )}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
  return (
    <section
      className="tw-sharing"
      aria-label={tr("Share and review time", "Enviar y revisar horas")}
    >
      <div className="tw-toolbar">
        {purpose !== "review" && <button
          disabled={busy}
          type="button"
          aria-pressed={mode === "send"}
          onClick={() => open("send")}
        >
          {purpose === "personal" ? tr("Send a copy", "Enviar una copia") : tr("Send timesheet", "Enviar hoja de horas")}
        </button>}
        {purpose !== "review" && <button
          disabled={busy}
          type="button"
          aria-pressed={mode === "inbox"}
          onClick={() => open("inbox")}
        >
          {tr("Received", "Recibidas")}
        </button>}
        {owner && purpose !== "personal" && (
          <button
            disabled={busy}
            type="button"
            aria-pressed={mode === "review"}
            onClick={() => open("review")}
          >
            {purpose === "review" ? tr("Review logged hours (owner)", "Revisar horas registradas (propietario)") : tr("Review team hours", "Revisar horas del equipo")}
          </button>
        )}
        {mode && (
          <button
            disabled={busy}
            type="button"
            onClick={() => {
              clear();
              setMode(null);
            }}
          >
            {tr("Close", "Cerrar")}
          </button>
        )}
      </div>
      {(mode === "send" || mode === "review") && (
        <div className="tw-toolbar">
          <label>
            {mode === "send"
              ? tr("Recipient", "Destinatario")
              : tr("Person", "Persona")}
            <NativeSelect
              value={person}
              disabled={busy}
              onChange={(e) => {
                setPerson(e.target.value);
                clear();
              }}
            >
              <option value="">
                {tr("Choose a person", "Selecciona una persona")}
              </option>
              {(mode === "send"
                ? people.filter((p) => p.id !== userId)
                : authors
              ).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label>
            {tr("From", "Desde")}
            <input
              type="date"
              value={from}
              disabled={busy}
              onChange={(e) => {
                setFrom(e.target.value);
                clear();
              }}
            />
          </label>
          <label>
            {tr("To", "Hasta")}
            <input
              type="date"
              value={to}
              disabled={busy}
              onChange={(e) => {
                setTo(e.target.value);
                clear();
              }}
            />
          </label>
          {mode === "send" && (
            <label>
              {tr("Sheet", "Hoja")}
              <NativeSelect
                value={sheet}
                disabled={busy}
                onChange={(e) => {
                  setSheet(e.target.value);
                  clear();
                }}
              >
                <option value="">{tr("All sheets", "Todas las hojas")}</option>
                <option value="default">
                  {tr("My timesheet", "Mi hoja de horas")}
                </option>
                {sheets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <button
            type="button"
            disabled={busy || !person || !validTimeRange(from, to)}
            onClick={() => {
              clear();
              void run(() => load());
            }}
          >
            {tr("Preview hours", "Previsualizar horas")}
          </button>
        </div>
      )}
      {mode === "send" && (
        <p>
          {tr(
            "Review the entries before sending. The recipient will see a copy in Received, not your other hours. No email is sent.",
            "Revisa los registros antes de enviar. La persona recibirá una copia en Recibidas, sin acceso a tus otras horas. No se envía correo.",
          )}
        </p>
      )}
      {mode === "review" && (
        <p>
          {tr(
            "Read-only review of saved hours for this workspace. Running timers are not included.",
            "Consulta de solo lectura de horas guardadas en este espacio. No incluye temporizadores activos.",
          )}
        </p>
      )}
      {busy && <p role="status">{tr("Working…", "Procesando…")}</p>}
      {notice && <p role="status">{notice}</p>}
      {preview &&
        (preview.length ? (
          table(preview)
        ) : (
          <p>
            {tr(
              "No saved hours in this period.",
              "No hay horas guardadas en este período.",
            )}
          </p>
        ))}
      {mode === "inbox" && !busy && !notice && !inbox.length && (
        <p>{tr("No received sheets.", "No has recibido hojas de horas.")}</p>
      )}
      {mode === "inbox" &&
        inbox.map((report) => (
          <details key={report.id}>
            <summary>
              {people.find((p) => p.id === report.senderId)?.name ||
                tr("Workspace member", "Integrante del espacio")}{" "}
              · {displayText(report.from)} – {displayText(report.to)}
            </summary>
            {table(Array.isArray(report.rows) ? report.rows : [])}
          </details>
        ))}
      {more && mode !== "send" && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              if (mode === "review") return load(true);
              const result = await service.inbox(userId, cursor);
              setInbox((old) => [...old, ...result.rows]);
              setCursor(result.cursor);
              setMore(result.more);
            })
          }
        >
          {tr("Load more", "Cargar más")}
        </button>
      )}
      {mode === "send" && preview && preview.length > 0 && submissionId && (
        <button
          type="button"
          disabled={busy || !person}
          onClick={() =>
            void run(async () => {
              await service.send(submissionId, {
                senderId: userId,
                recipientId: person,
                from,
                to,
                rows: preview,
              });
              clear();
              setNotice(
                tr(
                  "Timesheet sent to Received.",
                  "Hoja de horas enviada a Recibidas.",
                ),
              );
            })
          }
        >
          {tr("Confirm and send", "Confirmar y enviar")}
        </button>
      )}
    </section>
  );
}
