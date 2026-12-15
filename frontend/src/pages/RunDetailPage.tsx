import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  Code2,
  Database,
  Download,
  Gauge,
  ListChecks,
  ScrollText,
  Search,
  Square,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { api, isDemoMode, isDemoReplayRun } from "../api";
import {
  AppShell,
  ErrorState,
  PageLoader,
  StatusBadge,
  WorkflowTimeline,
} from "../components/Common";
import { ApprovalModal, ArtifactModal } from "../components/Modals";
import {
  AuditTab,
  DiagnosisTab,
  EvidenceTab,
  OverviewTab,
  RepairTab,
  VerificationTab,
} from "../components/RunTabs";
import { formatDate, humanize, shortId, stateLabels } from "../lib/format";
import { terminalStates } from "../types";

type TabId = "overview" | "evidence" | "diagnosis" | "repair" | "verification" | "audit";

const tabs: { id: TabId; label: string; icon: ReactNode }[] = [
  { id: "overview", label: "Overview", icon: <Gauge size={16} /> },
  { id: "evidence", label: "Evidence", icon: <Database size={16} /> },
  { id: "diagnosis", label: "Diagnosis", icon: <Search size={16} /> },
  { id: "repair", label: "Repair", icon: <Code2 size={16} /> },
  { id: "verification", label: "Verification", icon: <ListChecks size={16} /> },
  { id: "audit", label: "Audit", icon: <ScrollText size={16} /> },
];

export function RunDetailPage() {
  const { runId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (tabs.some((item) => item.id === params.get("tab")) ? params.get("tab") : "overview") as TabId;
  const queryClient = useQueryClient();
  const [actor, setActor] = useState(() => localStorage.getItem("incidentlab.actor") ?? "local-reviewer");
  const [artifact, setArtifact] = useState<{ title: string; ref: string } | null>(null);
  const [approvalDismissed, setApprovalDismissed] = useState(false);

  const run = useQuery({
    queryKey: ["run", runId],
    queryFn: () => api.run(runId),
    refetchInterval: (query) =>
      query.state.data && !terminalStates.has(query.state.data.state)
        ? isDemoMode
          ? 750
          : 1_500
        : false,
  });
  const evidence = useQuery({ queryKey: ["evidence", runId], queryFn: () => api.evidence(runId) });
  const hypotheses = useQuery({ queryKey: ["hypotheses", runId], queryFn: () => api.hypotheses(runId) });
  const candidates = useQuery({
    queryKey: ["candidates", runId],
    queryFn: () => api.candidates(runId),
    refetchInterval: run.data && !terminalStates.has(run.data.state) ? (isDemoMode ? 750 : 2_000) : false,
  });
  const verifications = useQuery({
    queryKey: ["verifications", runId],
    queryFn: () => api.verifications(runId),
    refetchInterval: run.data?.state === "VERIFYING" ? (isDemoMode ? 750 : 2_000) : false,
  });
  const events = useQuery({
    queryKey: ["events", runId],
    queryFn: () => api.events(runId),
    refetchInterval: run.data && !terminalStates.has(run.data.state) ? (isDemoMode ? 750 : 2_000) : false,
  });
  const modelUsage = useQuery({ queryKey: ["model-usage", runId], queryFn: () => api.modelUsage(runId) });

  useEffect(() => {
    if (!run.data) return;
    for (const key of ["evidence", "hypotheses", "candidates", "verifications", "events", "model-usage"]) {
      void queryClient.invalidateQueries({ queryKey: [key, runId] });
    }
  }, [queryClient, run.data?.state, runId]);

  const approval = useMutation({
    mutationFn: (decision: "approved" | "rejected") => api.approve(runId, actor.trim(), decision),
    onSuccess: async () => {
      localStorage.setItem("incidentlab.actor", actor.trim());
      setApprovalDismissed(true);
      await queryClient.invalidateQueries({ queryKey: ["run", runId] });
      await queryClient.invalidateQueries({ queryKey: ["events", runId] });
    },
  });
  const cancel = useMutation({
    mutationFn: () => api.cancel(runId, actor.trim()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["run", runId] }),
  });

  if (run.isLoading) {
    return (
      <AppShell>
        <PageLoader label="Loading run review" />
      </AppShell>
    );
  }
  if (run.error || !run.data) {
    return (
      <AppShell>
        <div className="page-content">
          <ErrorState error={run.error} />
        </div>
      </AppShell>
    );
  }

  const active = !terminalStates.has(run.data.state);
  const selectedEvidence = evidence.data ?? [];
  const selectedHypotheses = hypotheses.data ?? [];
  const selectedCandidates = candidates.data ?? [];
  const selectedVerifications = verifications.data ?? [];
  const selectedEvents = events.data ?? [];

  return (
    <AppShell>
      <header className="detail-topbar">
        <div className="detail-title-row">
          <div className="detail-title">
            <div className="breadcrumbs">
              <Link to="/runs">Runs</Link>
              <ChevronRight size={13} />
              <span>{humanize(run.data.scenario_id)}</span>
            </div>
            <h1>
              {humanize(run.data.scenario_id)}{" "}
              <StatusBadge value={run.data.state} label={stateLabels[run.data.state]} />
            </h1>
            <span className="detail-meta">
              Run <code>{shortId(run.data.id)}</code>
              {isDemoReplayRun(runId) ? " · guided replay" : ""} · commit{" "}
              <code>{shortId(run.data.pinned_commit)}</code> · started {formatDate(run.data.created_at)}
            </span>
          </div>
        </div>
        <div className="detail-actions">
          <a
            className="button"
            href={api.reportUrl(runId, "markdown")}
            download={isDemoMode ? `incidentlab-${run.data.scenario_id}.md` : undefined}
          >
            <Download size={16} /> Export report
          </a>
          {active && (!isDemoMode || isDemoReplayRun(runId)) ? (
            <button
              className="button button-danger"
              type="button"
              disabled={cancel.isPending || !actor.trim()}
              onClick={() => cancel.mutate()}
            >
              <Square size={14} /> Cancel
            </button>
          ) : null}
        </div>
      </header>
      <div className="detail-body">
        <WorkflowTimeline run={run.data} events={selectedEvents} />
        <nav className="tab-list" aria-label="Run review sections">
          {tabs.map((item) => (
            <button
              key={item.id}
              className={tab === item.id ? "tab active" : "tab"}
              type="button"
              onClick={() => setParams({ tab: item.id })}
            >
              {item.icon}
              {item.label}
              {item.id === "evidence" && selectedEvidence.length ? <span>{selectedEvidence.length}</span> : null}
              {item.id === "repair" && selectedCandidates.length ? <span>{selectedCandidates.length}</span> : null}
            </button>
          ))}
        </nav>

        <div className="tab-panel">
          {tab === "overview" ? (
            <OverviewTab
              run={run.data}
              evidence={selectedEvidence}
              candidates={selectedCandidates}
              verifications={selectedVerifications}
              verificationsLoading={verifications.isFetching}
              hypothesis={selectedHypotheses[0]}
              events={selectedEvents}
              modelUsage={modelUsage.data ?? []}
              onOpenApproval={() => setApprovalDismissed(false)}
            />
          ) : null}
          {tab === "evidence" ? (
            <EvidenceTab
              items={selectedEvidence}
              onArtifact={(item) => setArtifact({ title: `${humanize(item.kind)} evidence`, ref: item.artifact_ref })}
            />
          ) : null}
          {tab === "diagnosis" ? (
            <DiagnosisTab hypotheses={selectedHypotheses} evidence={selectedEvidence} />
          ) : null}
          {tab === "repair" ? (
            <RepairTab candidates={selectedCandidates} events={selectedEvents} />
          ) : null}
          {tab === "verification" ? (
            <VerificationTab
              run={run.data}
              candidates={selectedCandidates}
              verifications={selectedVerifications}
              onArtifact={(check) => setArtifact({ title: `${humanize(check.name)} log`, ref: check.artifact_ref })}
            />
          ) : null}
          {tab === "audit" ? <AuditTab events={selectedEvents} /> : null}
        </div>
      </div>
      {artifact ? (
        <ArtifactModal title={artifact.title} artifactRef={artifact.ref} onClose={() => setArtifact(null)} />
      ) : null}
      {run.data.state === "AWAITING_REPAIR_APPROVAL" && (!isDemoMode || isDemoReplayRun(runId)) && !approvalDismissed ? (
        <ApprovalModal
          actor={actor}
          setActor={setActor}
          approval={approval}
          onClose={() => setApprovalDismissed(true)}
        />
      ) : null}
    </AppShell>
  );
}
