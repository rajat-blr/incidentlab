import {
  AlertTriangle,
  Box,
  Check,
  CircleDot,
  Code2,
  LoaderCircle,
  Lock,
  OctagonX,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { ApiError, isDemoMode } from "../api";
import { failedStageIndex, humanize, stages, statusTone } from "../lib/format";
import type { AuditEvent, IncidentRun, RunState } from "../types";

export function StatusBadge({ value, label }: { value: string; label?: string }) {
  return (
    <span className={`status-badge status-${statusTone(value)}`}>
      <span className="status-dot" />
      {label ?? humanize(value)}
    </span>
  );
}

export function EmptyState({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <strong>{title}</strong>
      <p>{detail}</p>
    </div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  const detail = error instanceof ApiError ? error.message : "The request could not be completed.";
  return (
    <div className="notice notice-danger" role="alert">
      <AlertTriangle size={17} />
      <div>
        <strong>Unable to load this view</strong>
        <span>{detail}</span>
      </div>
    </div>
  );
}

export function PageLoader({ label }: { label: string }) {
  return <div className="page-loader"><LoaderCircle className="spin" size={20} /> {label}</div>;
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link className="brand" to="/runs">
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={16} strokeWidth={2.25} />
          </span>
          <span>IncidentLab</span>
        </Link>
        <nav className="primary-nav" aria-label="Primary navigation">
          <Link className="nav-link active" to="/runs">
            Runs
          </Link>
        </nav>
        <div className="environment-label">
          <span className="system-dot" /> {isDemoMode ? "Guided demo" : "Local development"}
        </div>
      </header>
      {isDemoMode ? (
        <aside className="demo-banner" aria-label="Demonstration mode">
          <div>
            <strong>Browser-only product demonstration</strong>
            <span>Start a guided replay or explore saved outcomes. No backend, API, or model requests are made.</span>
          </div>
          <a href="https://github.com/rajat-blr/incidentlab" target="_blank" rel="noreferrer">
            <Code2 size={15} /> View source
          </a>
        </aside>
      ) : null}
      <main className="main-shell">{children}</main>
      <footer className="app-footer">
        <span>IncidentLab · Evidence-backed incident diagnosis &amp; sandbox-verified repair</span>
        <div className="app-footer-items">
          <span><Workflow size={13} /> Temporal</span>
          <span><Lock size={13} /> SHA-256 Artifacts</span>
          <span><ShieldCheck size={13} /> Human Approval Gate</span>
          <span><Box size={13} /> Isolated Sandbox</span>
        </div>
      </footer>
    </div>
  );
}

export function RunProgress({ state }: { state: RunState }) {
  const index = stages.findIndex((stage) => stage.state === state);
  const completedWorkflow =
    state === "COMPLETED" ||
    state === "NO_VERIFIED_CANDIDATE" ||
    state === "INCONCLUSIVE" ||
    state === "CLOSED";
  const done = completedWorkflow ? stages.length : index >= 0 ? index : 0;
  return (
    <div className={`run-progress tone-${statusTone(state)}`} aria-label={`${done} of ${stages.length} stages complete`}>
      <span><i style={{ width: `${(done / stages.length) * 100}%` }} /></span>
      <small>{done} of {stages.length}</small>
    </div>
  );
}

export function WorkflowTimeline({ run, events }: { run: IncidentRun; events: AuditEvent[] }) {
  const activeIndex = stages.findIndex((stage) => stage.state === run.state);
  const failedIndex = failedStageIndex(run, events);
  const finished = ["COMPLETED", "NO_VERIFIED_CANDIDATE", "INCONCLUSIVE", "CLOSED"].includes(run.state);
  const successful = run.state === "COMPLETED";

  return (
    <section className={`workflow-timeline${successful ? " successful" : ""}`} aria-label="Workflow progress">
      {stages.map((stage, index) => {
        const failed = failedIndex === index;
        const complete =
          finished ||
          (activeIndex > index) ||
          (failedIndex !== null && index < failedIndex);
        const current = activeIndex === index;
        return (
          <div
            className={`workflow-stage${complete ? " complete" : ""}${current ? " current" : ""}${failed ? " failed" : ""}`}
            key={stage.state}
          >
            <span className="stage-marker">
              {failed ? (
                <OctagonX size={12} />
              ) : complete ? (
                <Check size={12} />
              ) : current ? (
                <CircleDot size={12} />
              ) : (
                index + 1
              )}
            </span>
            <span>{stage.label}</span>
          </div>
        );
      })}
    </section>
  );
}
