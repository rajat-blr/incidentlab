import {
  AlertTriangle,
  Check,
  ChevronRight,
  CircleDot,
  Code2,
  Database,
  FileCode2,
  Gauge,
  GitCommitHorizontal,
  ListChecks,
  LoaderCircle,
  OctagonX,
  Route,
  ScrollText,
  Search,
  ShieldCheck,
  TerminalSquare,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import {
  failureSummary,
  formatDate,
  humanize,
  shortId,
  stateLabels,
  statusTone,
} from "../lib/format";
import type {
  AuditEvent,
  EvidenceItem,
  Hypothesis,
  IncidentRun,
  ModelUsage,
  RepairCandidate,
  VerificationCheck,
  VerificationRun,
} from "../types";
import { terminalStates } from "../types";
import { EmptyState, StatusBadge } from "./Common";
import { DiffViewer } from "./DiffViewer";

export function OverviewTab({
  run,
  evidence,
  candidates,
  verifications,
  verificationsLoading,
  hypothesis,
  events,
  modelUsage,
  onOpenApproval,
}: {
  run: IncidentRun;
  evidence: EvidenceItem[];
  candidates: RepairCandidate[];
  verifications: VerificationRun[];
  verificationsLoading?: boolean;
  hypothesis: { summary: string; mechanism: string; confidence: string } | undefined;
  events: AuditEvent[];
  modelUsage: ModelUsage[];
  onOpenApproval: () => void;
}) {
  const reproduction = events.find((event) => event.kind === "reproduction_recorded");
  const responses: unknown[] = Array.isArray(reproduction?.details.responses)
    ? reproduction.details.responses
    : [reproduction?.details.response];
  const stockSequence = responses.flatMap((response) => {
    if (!response || typeof response !== "object" || !("remaining_inventory" in response)) return [];
    return typeof response.remaining_inventory === "number" ? [response.remaining_inventory] : [];
  });
  const failureSignal =
    typeof reproduction?.details.failure === "string"
      ? humanize(reproduction.details.failure)
      : stockSequence.some((value) => value < 0)
        ? "Negative inventory"
        : stockSequence.length > 1 && new Set(stockSequence).size === 1
          ? "Repeated stock value"
          : reproduction
            ? "See observed responses"
            : "Pending";
  const top = [...verifications].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))[0];
  const inputTokens = modelUsage.reduce((total, item) => total + item.input_tokens, 0);
  const outputTokens = modelUsage.reduce((total, item) => total + item.output_tokens, 0);
  const estimatedCost = modelUsage.reduce((total, item) => total + Number(item.estimated_cost_usd), 0);
  const emptyConclusion = failureSummary(run, events, evidence);
  const isTerminal = terminalStates.has(run.state);
  const reachedVerification =
    run.state === "COMPLETED" ||
    run.state === "NO_VERIFIED_CANDIDATE" ||
    run.state === "INCONCLUSIVE";
  const verificationLabel = top
    ? top.outcome
    : verificationsLoading && reachedVerification
      ? "Loading…"
      : isTerminal
        ? "Not reached"
        : "Pending";
  const verificationSubtext = top?.rank
    ? `Rank ${top.rank} · ${top.score_version}`
    : verificationsLoading && reachedVerification
      ? "Fetching verification result"
      : isTerminal
        ? "Stopped before verification"
        : "No result yet";

  return (
    <div className="overview-grid">
      {run.state === "AWAITING_REPAIR_APPROVAL" ? (
        <section className="decision-banner span-two">
          <div>
            <span className="section-label">Decision required</span>
            <h2>Review the diagnosis before generating a repair</h2>
            <p>Approval permits one bounded patch proposal. It does not execute, merge, or deploy code.</p>
          </div>
          <button className="button button-primary" type="button" onClick={onOpenApproval}>
            Review decision <ChevronRight size={16} />
          </button>
        </section>
      ) : null}
      <section className="panel conclusion-panel span-two">
        <div className="panel-head">
          <div>
            <span className="section-label">Current conclusion</span>
            <h2>{hypothesis?.summary ?? emptyConclusion.title}</h2>
          </div>
          {hypothesis ? (
            <span className="confidence-label">
              <CircleDot size={13} />
              {humanize(hypothesis.confidence)} confidence
            </span>
          ) : null}
        </div>
        <div className="panel-body">
          <p className="lead-copy">{hypothesis?.mechanism ?? emptyConclusion.detail}</p>
          {!hypothesis && emptyConclusion.reason ? (
            <div className="failure-callout" role="alert">
              <AlertTriangle size={15} />
              <code>{emptyConclusion.reason}</code>
            </div>
          ) : null}
        </div>
      </section>
      <section className="summary-strip span-two">
        <div>
          <span>State</span>
          <strong>{stateLabels[run.state]}</strong>
          <small>Updated {formatDate(run.updated_at)}</small>
        </div>
        <div>
          <span>Evidence</span>
          <strong>{evidence.length} facts</strong>
          <small>{evidence.filter((item) => item.kind === "gap").length} explicit gaps</small>
        </div>
        <div>
          <span>Candidates</span>
          <strong>{candidates.length}</strong>
          <small>{candidates.length ? "Policy accepted" : "None accepted"}</small>
        </div>
        <div>
          <span>Verification</span>
          <strong className={top ? `text-${statusTone(top.outcome)}` : ""}>{verificationLabel}</strong>
          <small>{verificationSubtext}</small>
        </div>
        <div>
          <span>Model usage</span>
          <strong>{inputTokens + outputTokens} tokens</strong>
          <small>{modelUsage.length} calls · ${estimatedCost.toFixed(6)}</small>
        </div>
      </section>
      <section className="panel span-two">
        <div className="panel-head">
          <div>
            <span className="section-label">Reproduction</span>
            <h2>Observed incident facts</h2>
          </div>
          <Route size={18} />
        </div>
        <div className="panel-body fact-row">
          <div>
            <span>Status sequence</span>
            <strong>
              {Array.isArray(reproduction?.details.statuses)
                ? reproduction.details.statuses.join(" → ")
                : "Pending"}
            </strong>
          </div>
          <div>
            <span>Failure signal</span>
            <strong>{failureSignal}</strong>
          </div>
          {stockSequence.length ? (
            <div>
              <span>Stock sequence</span>
              <strong>{stockSequence.join(" → ")}</strong>
            </div>
          ) : null}
          <div>
            <span>Pinned commit</span>
            <strong><code>{shortId(run.pinned_commit)}</code></strong>
          </div>
        </div>
      </section>
    </div>
  );
}

const evidenceIcons: Record<EvidenceItem["kind"], ReactNode> = {
  metric: <Gauge size={17} />,
  trace: <Route size={17} />,
  log: <TerminalSquare size={17} />,
  commit: <GitCommitHorizontal size={17} />,
  source: <FileCode2 size={17} />,
  gap: <AlertTriangle size={17} />,
};

export function EvidenceTab({
  items,
  onArtifact,
}: {
  items: EvidenceItem[];
  onArtifact: (item: EvidenceItem) => void;
}) {
  const [kind, setKind] = useState<"all" | EvidenceItem["kind"]>("all");
  const [selectedId, setSelectedId] = useState("");
  if (!items.length) {
    return (
      <EmptyState
        icon={<Database size={24} />}
        title="No evidence recorded"
        detail="Evidence will appear after collection completes."
      />
    );
  }
  const filtered = kind === "all" ? items : items.filter((item) => item.kind === kind);
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0];
  const kinds = Array.from(new Set(items.map((item) => item.kind)));

  return (
    <div className="evidence-workspace">
      <aside className="evidence-browser">
        <div className="evidence-browser-head">
          <strong>Evidence</strong>
          <span>{filtered.length} facts</span>
        </div>
        <div className="evidence-filters" aria-label="Evidence type filters">
          <button type="button" className={kind === "all" ? "active" : ""} onClick={() => setKind("all")}>
            All
          </button>
          {kinds.map((value) => (
            <button
              type="button"
              className={kind === value ? "active" : ""}
              key={value}
              onClick={() => setKind(value)}
            >
              {humanize(value)}
            </button>
          ))}
        </div>
        <div className="evidence-list">
          {filtered.map((item) => (
            <button
              type="button"
              className={`evidence-list-item${selected?.id === item.id ? " active" : ""}${item.kind === "gap" ? " gap" : ""}`}
              key={item.id}
              onClick={() => setSelectedId(item.id)}
            >
              <span className="evidence-list-icon">{evidenceIcons[item.kind]}</span>
              <span>
                <strong>{item.summary}</strong>
                <small>{humanize(item.kind)} · {item.service}</small>
              </span>
            </button>
          ))}
        </div>
      </aside>
      {selected ? (
        <article className="evidence-detail">
          <div className="evidence-detail-head">
            <div>
              <span className="section-label">{humanize(selected.kind)} evidence</span>
              <h2>{selected.summary}</h2>
            </div>
            <button className="button button-small" type="button" onClick={() => onArtifact(selected)}>
              Open raw artifact
            </button>
          </div>
          <dl className="evidence-properties">
            <div><dt>Service</dt><dd>{selected.service}</dd></div>
            <div><dt>Source</dt><dd>{selected.source}</dd></div>
            <div><dt>Observed</dt><dd>{formatDate(selected.observed_start)}</dd></div>
            <div><dt>Retrieval</dt><dd>{humanize(selected.retrieval_method)}</dd></div>
          </dl>
          <div className="integrity-block">
            <ShieldCheck size={16} />
            <div>
              <strong>Artifact integrity verified</strong>
              <code>sha256:{selected.content_sha256}</code>
            </div>
          </div>
        </article>
      ) : (
        <EmptyState
          icon={<Database size={24} />}
          title="No matching evidence"
          detail="Choose another evidence type."
        />
      )}
    </div>
  );
}

function CitationList({
  title,
  ids,
  byId,
  tone,
}: {
  title: string;
  ids: string[];
  byId: Map<string, EvidenceItem>;
  tone: string;
}) {
  return (
    <div className="citation-list">
      <h3>{title}</h3>
      {ids.length ? (
        ids.map((id) => (
          <div className={`citation citation-${tone}`} key={id}>
            <span>{tone === "support" ? <Check size={14} /> : <AlertTriangle size={14} />}</span>
            <div>
              <strong>{byId.get(id)?.summary ?? id}</strong>
              <small>{byId.get(id)?.kind ?? "unresolved"} · <code>{shortId(id, 12)}</code></small>
            </div>
          </div>
        ))
      ) : (
        <p className="muted-copy">None recorded.</p>
      )}
    </div>
  );
}

export function DiagnosisTab({
  hypotheses,
  evidence,
}: {
  hypotheses: Hypothesis[];
  evidence: EvidenceItem[];
}) {
  const byId = new Map(evidence.map((item) => [item.id, item]));
  return (
    <div className="stack">
      {!hypotheses.length ? (
        <EmptyState
          icon={<Search size={24} />}
          title="No validated diagnosis"
          detail="Hypotheses will appear after the diagnosis stage completes."
        />
      ) : null}
      {hypotheses.map((hypothesis, index) => (
        <article className="panel" key={hypothesis.id}>
          <div className="panel-head">
            <div>
              <span className="section-label">
                Hypothesis {index + 1} · {hypothesis.supporting_evidence_ids.length} supporting facts
              </span>
              <h2>{hypothesis.summary}</h2>
            </div>
            <span className="confidence-label">
              <CircleDot size={13} />
              {humanize(hypothesis.confidence)} confidence
            </span>
          </div>
          <div className="panel-body">
            <p className="lead-copy">{hypothesis.mechanism}</p>
            <div className="citation-columns">
              <CitationList title="Supporting evidence" ids={hypothesis.supporting_evidence_ids} byId={byId} tone="support" />
              <CitationList title="Contradicting evidence" ids={hypothesis.contradicting_evidence_ids} byId={byId} tone="contradict" />
            </div>
            <div className="provenance">
              Model <code>{hypothesis.model_id ?? "unknown"}</code> · Prompt <code>{hypothesis.prompt_version ?? "unknown"}</code>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export function RepairTab({
  candidates,
  events,
}: {
  candidates: RepairCandidate[];
  events: AuditEvent[];
}) {
  const [selected, setSelected] = useState(0);
  const candidate = candidates[selected] ?? candidates[0];
  const decisions = events.filter((event) => event.kind === "repair_policy_decision");
  if (!candidate) {
    return (
      <EmptyState
        icon={<Code2 size={24} />}
        title="No accepted repair"
        detail="An approved diagnosis must produce a policy-compliant candidate before a diff appears."
      />
    );
  }
  return (
    <div className="repair-layout">
      <aside className="candidate-list">
        <span className="eyebrow">Candidates</span>
        {candidates.map((item, index) => (
          <button
            className={index === selected ? "candidate-option active" : "candidate-option"}
            type="button"
            key={item.id}
            onClick={() => setSelected(index)}
          >
            <span>Candidate {index + 1}</span>
            <small>{shortId(item.diff_sha256, 12)}</small>
          </button>
        ))}
        <div className="policy-summary">
          <ShieldCheck size={17} />
          <div>
            <strong>{candidate.policy_status}</strong>
            <span>{candidate.policy_version}</span>
          </div>
        </div>
      </aside>
      <div className="stack">
        <section className="panel">
          <div className="panel-head">
            <div>
              <span className="eyebrow">Expected change</span>
              <h2>{candidate.explanation}</h2>
            </div>
            <StatusBadge value="accepted" label="Policy accepted" />
          </div>
          <div className="panel-body">
            <p className="lead-copy">{candidate.expected_behavior}</p>
            <div className="metadata-grid">
              <span>Generator<strong>{candidate.generator_id}</strong></span>
              <span>Changed path<strong>{candidate.changed_paths.join(", ")}</strong></span>
              <span>Diff hash<strong><code>{shortId(candidate.diff_sha256, 16)}</code></strong></span>
            </div>
          </div>
        </section>
        <DiffViewer diff={candidate.unified_diff} />
        {decisions.length ? (
          <section className="panel">
            <div className="panel-head">
              <h2>Policy decisions</h2>
              <span className="muted-copy">{decisions.length} evaluated</span>
            </div>
            <div className="decision-list">
              {decisions.map((event) => (
                <div className="decision-row" key={event.id}>
                  <StatusBadge
                    value={event.details.accepted ? "PASS" : "FAIL"}
                    label={event.details.accepted ? "Accepted" : "Rejected"}
                  />
                  <span>{String(event.details.category ?? "unknown")}</span>
                  <small>{String(event.details.detail ?? "")}</small>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function VerificationRow({
  check,
  onArtifact,
}: {
  check: VerificationCheck;
  onArtifact: (check: VerificationCheck) => void;
}) {
  const duration = Math.max(0, new Date(check.finished_at).getTime() - new Date(check.started_at).getTime());
  return (
    <div className="check-row">
      <span>
        <span className={`check-icon status-${statusTone(check.outcome)}`}>
          {check.outcome === "PASS" ? (
            <Check size={13} />
          ) : check.outcome === "FAIL" ? (
            <OctagonX size={13} />
          ) : (
            <AlertTriangle size={13} />
          )}
        </span>
        {humanize(check.name)}
        {check.failure_reason ? <small>{humanize(check.failure_reason)}</small> : null}
      </span>
      <span>{(duration / 1000).toFixed(1)}s</span>
      <span>{check.exit_code ?? "—"}</span>
      <StatusBadge value={check.outcome} />
      <button className="button button-small" type="button" onClick={() => onArtifact(check)}>
        View log
      </button>
    </div>
  );
}

export function VerificationTab({
  run,
  candidates,
  verifications,
  onArtifact,
}: {
  run: IncidentRun;
  candidates: RepairCandidate[];
  verifications: VerificationRun[];
  onArtifact: (check: VerificationCheck) => void;
}) {
  const ordered = [...verifications].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  if (!ordered.length) {
    return (
      <EmptyState
        icon={run.state === "VERIFYING" ? <LoaderCircle className="spin" size={24} /> : <ListChecks size={24} />}
        title={run.state === "VERIFYING" ? "Sandbox verification is running" : "No verification recorded"}
        detail={
          run.state === "VERIFYING"
            ? "The trusted verifier is checking the baseline, build, tests, and repeated incident replay. This view updates automatically."
            : "Verification facts appear after a policy-accepted candidate reaches the sandbox."
        }
      />
    );
  }
  return (
    <div className="stack">
      {ordered.map((verification) => {
        const candidate = candidates.find((item) => item.id === verification.candidate_id);
        const passed = verification.checks.filter((check) => check.outcome === "PASS").length;
        const resultLabel =
          verification.outcome === "PASS"
            ? "passed"
            : verification.outcome === "FAIL"
              ? "failed"
              : "inconclusive";
        return (
          <article className="panel verification-panel" key={verification.id}>
            <div className={`verification-result status-${statusTone(verification.outcome)}`}>
              <span className="verification-result-icon">
                {verification.outcome === "PASS" ? (
                  <Check size={20} />
                ) : verification.outcome === "FAIL" ? (
                  <OctagonX size={20} />
                ) : (
                  <AlertTriangle size={20} />
                )}
              </span>
              <div>
                <h2>Verification {resultLabel}</h2>
                <p>
                  {passed} of {verification.checks.length} mandatory checks passed · candidate rank{" "}
                  {verification.rank ?? "—"}
                </p>
              </div>
            </div>
            <div className="panel-head">
              <div>
                <span className="section-label">
                  Candidate {candidate ? shortId(candidate.id) : shortId(verification.candidate_id)}
                </span>
                <h2>{candidate?.explanation ?? "Repair candidate"}</h2>
              </div>
            </div>
            <div className="verification-summary">
              <span>Score version<strong>{verification.score_version}</strong></span>
              <span>
                Environment
                <strong><code>{shortId(verification.environment_digest.replace("sha256:", ""), 16)}</code></strong>
              </span>
              <span>Changed lines<strong>{verification.score?.changed_lines ?? "—"}</strong></span>
            </div>
            <div className="table-scroll">
              <div className="check-table">
                <div className="check-header">
                  <span>Mandatory check</span>
                  <span>Duration</span>
                  <span>Exit</span>
                  <span>Outcome</span>
                  <span />
                </div>
                {verification.checks.map((check) => (
                  <VerificationRow key={check.name} check={check} onArtifact={onArtifact} />
                ))}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function AuditTab({ events }: { events: AuditEvent[] }) {
  if (!events.length) {
    return (
      <EmptyState
        icon={<ScrollText size={24} />}
        title="No audit events"
        detail="Durable workflow effects will appear here."
      />
    );
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <span className="eyebrow">Immutable history</span>
          <h2>Run audit trail</h2>
        </div>
        <span className="muted-copy">{events.length} events</span>
      </div>
      <div className="audit-list">
        {events.map((event) => (
          <article className="audit-event" key={event.id}>
            <div className="audit-time">{formatDate(event.created_at)}</div>
            <span className="audit-marker" />
            <div className="audit-content">
              <h3>{humanize(event.kind)}</h3>
              <p>{event.actor} · <code>{shortId(event.correlation_id, 16)}</code></p>
              <details>
                <summary>Event details</summary>
                <pre>{JSON.stringify(event.details, null, 2)}</pre>
              </details>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
