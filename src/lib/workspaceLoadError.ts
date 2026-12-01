import { localize } from "./localize";
import type { Locale } from "./localeStore";

function errorCode(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return "";
  return String(error.code || "").toLowerCase();
}

function errorMessage(error: unknown) {
  if (!error || typeof error !== "object" || !("message" in error)) return "";
  return String(error.message || "").toLowerCase();
}

export function isFirestorePermissionDenied(error: unknown) {
  const code = errorCode(error);
  return code === "permission-denied" || code === "firestore/permission-denied"
    || /missing or insufficient permissions/.test(errorMessage(error));
}

/** Permission denials are expected for collections the member cannot read. Keep them out of the console. */
export function logFirestoreListenError(name: string, error: unknown) {
  if (isFirestorePermissionDenied(error)) return;
  console.error(`Firestore ${name} query failed`, error);
}

export function isFirestoreQuotaError(error: unknown) {
  const code = errorCode(error);
  return code === "resource-exhausted" || code === "firestore/resource-exhausted"
    || /quota exceeded|daily quota/.test(errorMessage(error));
}

export type WorkspaceRecoveryReason = "usage" | "membership" | "temporary" | "invite" | "approval" | "unknown";

export function workspaceRecoveryReason(error: unknown): WorkspaceRecoveryReason {
  if (isFirestoreQuotaError(error)) return "usage";
  if (isFirestorePermissionDenied(error)) return "membership";
  const code = errorCode(error).replace(/^firestore\//, "");
  if (["unavailable", "deadline-exceeded"].includes(code) ||
    /offline|timed out|not confirmed by server/.test(errorMessage(error))) return "temporary";
  return "unknown";
}

export function workspaceRecoveryMessage(reason: WorkspaceRecoveryReason, locale: Locale): string {
  const tr = (en: string, es: string) => localize(locale, en, es);
  switch (reason) {
    case "usage": return tr("The data service reached a usage limit. Ask an administrator to check service usage, then try again.", "El servicio de datos alcanzó un límite de uso. Pide a un administrador que revise el consumo del servicio y vuelve a intentarlo.");
    case "membership": return tr("Certo could not verify your access. Ask a workspace administrator to check your membership.", "Certo no pudo verificar tu acceso. Pide a un administrador del espacio que revise tu membresía.");
    case "temporary": return tr("Certo could not confirm your data right now. Wait a moment and try again. This error did not delete your records.", "Certo no pudo confirmar tus datos en este momento. Espera un momento y vuelve a intentarlo. Este error no eliminó tus registros.");
    case "invite": return tr("Open the invitation from your email and sign in with the same address. If you cannot find it, ask an administrator to resend it.", "Abre la invitación de tu correo e inicia sesión con esa misma dirección. Si no la encuentras, pide a un administrador que la reenvíe.");
    case "approval": return tr("Your access request is awaiting approval. Try again after a workspace administrator approves it.", "Tu solicitud de acceso está pendiente de aprobación. Vuelve a intentarlo después de que un administrador del espacio la apruebe.");
    default: return tr("Try again. If the problem continues, ask a workspace administrator for help.", "Vuelve a intentarlo. Si el problema continúa, pide ayuda a un administrador del espacio.");
  }
}

/** Firebase project used by Certo Work production (from Worker FIREBASE_PROJECT_ID). */
export const CERTO_FIREBASE_PROJECT_ID = "gen-lang-client-0277783597";

export function firestoreUsageConsoleUrl(projectId = CERTO_FIREBASE_PROJECT_ID) {
  return `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/usage/details`;
}
