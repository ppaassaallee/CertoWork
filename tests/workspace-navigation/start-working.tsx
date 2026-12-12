import { useState } from "react";
import { createRoot } from "react-dom/client";
import { StartWorkingDialog } from "../../src/features/start-working/StartWorking";
import { StartWorkingButton } from "../../src/features/start-working/StartWorkingButton";
import { setLocale } from "../../src/lib/i18n";
import "../../src/index.css";

const params = new URLSearchParams(location.search);
setLocale(params.has("es") ? "es" : "en");

function Fixture() {
  const [open, setOpen] = useState(false);
  const [changed, setChanged] = useState("");
  return <>
    <StartWorkingButton onClick={() => setOpen(true)} />
    <output data-testid="focus-update">{changed}</output>
    {open && <StartWorkingDialog sessionKey="focus-fixture" scopeLabel="Vanguard"
      items={[{ id: "work", title: "Write the brief", estimateMinutes: 20 }, { id: "waiting", title: "Await data", status: "blocked" }]}
      events={[]} calendarConnected={false}
      onClose={() => setOpen(false)}
      request={async kind => {
        if (params.has("offline")) throw new Error("offline");
        return kind === "focus_plan" ? { steps: [{ id: "work", next: "Draft the opening paragraph.", reason: "It goes out today." }] }
          : { status: "in_progress", followUp: "Check the revised numbers", comment: "The opening is drafted." };
      }}
      onApply={async (id, change) => setChanged(`${id}/${change.kind}/${change.value}`)}
    />}
  </>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
