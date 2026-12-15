import type { AuditEvent, EvidenceItem, IncidentRun, RunState } from "../types";

export const stages: { label: string; state: RunState }[] = [
  { label: "Reproduce", state: "REPRODUCING" },
  { label: "Collect", state: "COLLECTING" },
  { label: "Diagnose", state: "DIAGNOSING" },
  { label: "Approval", state: "AWAITING_REPAIR_APPROVAL" },
  { label: "Generate", state: "GENERATING" },
  { label: "Verify", state: "VERIFYING" },
  { label: "Report", state: "REPORTING" },
];

export const stateLabels: Record<RunState, string> = {
  CREATED: "Created",
  REPRODUCING: "Reproducing",
  COLLECTING: "Collecting evidence",
  DIAGNOSING: "Diagnosing",
  AWAITING_REPAIR_APPROVAL: "Awaiting approval",
  GENERATING: "Generating repair",
  VERIFYING: "Verifying",
  REPORTING: "Building report",
  COMPLETED: "Completed",
  NO_VERIFIED_CANDIDATE: "No verified candidate",
  INCONCLUSIVE: "Inconclusive",
  CLOSED: "Closed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

export type RunFilter = "ALL" | "NEEDS_ATTENTION" | RunState;

export const attentionStates = new Set<RunState>([
  "FAILED",
  "NO_VERIFIED_CANDIDATE",
  "INCONCLUSIVE",
]);

export function statusTone(state: RunState | string) {
  if (state === "COMPLETED" || state === "PASS" || state === "accepted") return "success";
  if (state === "FAILED" || state === "FAIL" || state === "NO_VERIFIED_CANDIDATE") {
    return "danger";
  }
  if (state === "INCONCLUSIVE" || state === "AWAITING_REPAIR_APPROVAL") return "warning";
  if (state === "CANCELLED" || state === "CLOSED") return "neutral";
  return "active";
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function shortId(value: string, length = 8) {
  return value.slice(0, length).replace(/-+$/, "");
}

export function humanize(value: string) {
  return value
    .toLowerCase()
    .replaceAll(/[_-]/g, " ")
    .replace(/^./, (letter) => letter.toUpperCase());
}

export function failedStageIndex(run: IncidentRun, events: AuditEvent[]): number | null {
  if (run.state !== "FAILED") return null;
  let lastStageIndex: number | null = null;
  for (const event of events) {
    if (event.kind === "state_changed" && typeof event.details.to === "string") {
      const idx = stages.findIndex((stage) => stage.state === event.details.to);
      if (idx >= 0) lastStageIndex = idx;
    } else if (event.kind === "diagnosis_rejected") {
      lastStageIndex = stages.findIndex((stage) => stage.state === "DIAGNOSING");
    } else if (event.kind === "repair_rejected") {
      lastStageIndex = stages.findIndex((stage) => stage.state === "GENERATING");
    }
  }
  return lastStageIndex;
}

export function failureSummary(
  run: IncidentRun,
  events: AuditEvent[],
  evidence: EvidenceItem[],
): { title: string; detail: string; reason?: string } {
  if (run.state === "CANCELLED") {
    return {
      title: "Investigation was cancelled",
      detail: "An operator stopped this run before a validated diagnosis or repair candidate was produced.",
    };
  }
  if (run.state !== "FAILED") {
    return {
      title: "Diagnosis has not completed",
      detail: "IncidentLab is still collecting facts for this run.",
    };
  }

  const diagnosisRejected = [...events].reverse().find((event) => event.kind === "diagnosis_rejected");
  if (diagnosisRejected) {
    const category = String(diagnosisRejected.details.category ?? "DiagnosisError");
    const detail = String(diagnosisRejected.details.detail ?? "");
    return {
      title: "Diagnosis failed validation",
      detail: `${evidence.length} evidence facts were collected, but the model's diagnosis was rejected by strict citation and budget checks.`,
      reason: detail ? `${category}: ${detail}` : category,
    };
  }

  const repairRejected = [...events].reverse().find((event) => event.kind === "repair_rejected");
  if (repairRejected) {
    const category = String(repairRejected.details.category ?? "RepairError");
    const detail = String(repairRejected.details.detail ?? "");
    return {
      title: "Repair generation failed",
      detail: "Diagnosis completed, but repair generation failed before producing a policy-accepted candidate.",
      reason: detail ? `${category}: ${detail}` : category,
    };
  }

  const failedEvent = [...events]
    .reverse()
    .find((event) => event.kind === "state_changed" && event.details.to === "FAILED");
  const category = typeof failedEvent?.details.failure_category === "string"
    ? failedEvent.details.failure_category
    : undefined;
  const message = typeof failedEvent?.details.failure_message === "string"
    ? failedEvent.details.failure_message
    : undefined;
  const stageIdx = failedStageIndex(run, events);
  const stageName = stageIdx !== null ? stages[stageIdx]?.label.toLowerCase() ?? null : null;

  return {
    title: stageName ? `Investigation failed during ${stageName}` : "Investigation failed",
    detail: "The workflow terminated before completing all stages. See the audit trail for full event history.",
    reason: message ? `${category ?? "Error"}: ${message}` : category,
  };
}
