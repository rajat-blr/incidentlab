import { type UseMutationResult, useQuery } from "@tanstack/react-query";
import { LoaderCircle, Play, ShieldCheck, X } from "lucide-react";
import type { FormEvent } from "react";

import { api, isDemoMode } from "../api";
import { humanize } from "../lib/format";
import type { IncidentRun, ScenarioSummary } from "../types";
import { ErrorState, PageLoader } from "./Common";

export function CreateRunModal({
  scenarios,
  scenario,
  setScenario,
  createRun,
  onSubmit,
  onClose,
}: {
  scenarios: ScenarioSummary[] | undefined;
  scenario: string;
  setScenario: (value: string) => void;
  createRun: UseMutationResult<IncidentRun, Error, void>;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">{isDemoMode ? "Guided replay" : "New run"}</span>
            <h2 id="create-title">{isDemoMode ? "Start a demo investigation" : "Start an investigation"}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <form onSubmit={onSubmit}>
          <label className="form-field">
            <span>Scenario</span>
            <select value={scenario} onChange={(event) => setScenario(event.target.value)} required>
              <option value="" disabled>Select a scenario</option>
              {scenarios?.map((item) => (
                <option key={item.id} value={item.id}>
                  {humanize(item.id)} · {item.service}
                </option>
              ))}
            </select>
          </label>
          {scenario ? (
            <p className="scenario-description">
              {scenarios?.find((item) => item.id === scenario)?.description}
            </p>
          ) : null}
          {isDemoMode ? (
            <div className="approval-safety">
              <ShieldCheck size={18} />
              <span>This replays curated saved data in your browser. It does not call a backend or model.</span>
            </div>
          ) : null}
          {createRun.error ? <ErrorState error={createRun.error} /> : null}
          <div className="modal-actions">
            <button className="button" type="button" onClick={onClose}>Cancel</button>
            <button className="button button-primary" disabled={createRun.isPending || !scenario} type="submit">
              {createRun.isPending ? <LoaderCircle className="spin" size={16} /> : <Play size={16} />}
              {isDemoMode ? "Start guided replay" : "Start run"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function ApprovalModal({
  actor,
  setActor,
  approval,
  onClose,
}: {
  actor: string;
  setActor: (value: string) => void;
  approval: UseMutationResult<{ run_id: string; decision: string }, Error, "approved" | "rejected">;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal approval-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">Human checkpoint</span>
            <h2 id="approval-title">Generate a bounded repair?</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <p className="modal-lead">
          {isDemoMode
            ? "IncidentLab has completed the saved diagnosis. Approving continues the browser-only replay and reveals the curated repair and verification facts. No model request is made."
            : "IncidentLab has completed diagnosis. Approving permits the configured OpenAI model to propose a small patch against the pinned commit. Deterministic policy and sandbox verification still run before anything is marked successful."}
        </p>
        <div className="approval-safety">
          <ShieldCheck size={18} />
          <span>No merge, deployment, or model-provided command execution.</span>
        </div>
        <label className="actor-field">
          <span>Decision recorded as</span>
          <input value={actor} maxLength={128} onChange={(event) => setActor(event.target.value)} />
        </label>
        {approval.error ? <ErrorState error={approval.error} /> : null}
        <div className="modal-actions approval-modal-actions">
          <button
            className="button"
            type="button"
            disabled={approval.isPending || !actor.trim()}
            onClick={() => approval.mutate("rejected")}
          >
            Reject and close run
          </button>
          <button
            className="button button-primary"
            type="button"
            disabled={approval.isPending || !actor.trim()}
            onClick={() => approval.mutate("approved")}
          >
            {approval.isPending ? <LoaderCircle className="spin" size={16} /> : <ShieldCheck size={16} />}{" "}
            {isDemoMode ? "Continue saved replay" : "Approve repair generation"}
          </button>
        </div>
      </section>
    </div>
  );
}

export function ArtifactModal({
  title,
  artifactRef,
  onClose,
}: {
  title: string;
  artifactRef: string;
  onClose: () => void;
}) {
  const artifact = useQuery({
    queryKey: ["artifact", artifactRef],
    queryFn: () => api.artifactText(artifactRef),
  });
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal artifact-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="artifact-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">Hash-verified raw data</span>
            <h2 id="artifact-title">{title}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {artifact.isLoading ? <PageLoader label="Loading artifact" /> : null}
        {artifact.error ? <ErrorState error={artifact.error} /> : null}
        {artifact.data ? <pre className="artifact-content">{artifact.data}</pre> : null}
      </section>
    </div>
  );
}
