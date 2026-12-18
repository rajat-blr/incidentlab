import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Cpu,
  GitCommitHorizontal,
  Lock,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Workflow,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api, isDemoMode, isDemoReplayRun } from "../api";
import {
  AppShell,
  EmptyState,
  ErrorState,
  PageLoader,
  RunProgress,
  StatusBadge,
} from "../components/Common";
import { CreateRunModal } from "../components/Modals";
import {
  type RunFilter,
  attentionStates,
  formatDate,
  humanize,
  shortId,
  stateLabels,
} from "../lib/format";
import type { IncidentRun, RunState } from "../types";
import { terminalStates } from "../types";

const PAGE_SIZE = 50;

export function RunsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<RunFilter>("ALL");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [scenario, setScenario] = useState("");
  const [extraRuns, setExtraRuns] = useState<IncidentRun[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [extraHasMore, setExtraHasMore] = useState<boolean | null>(null);

  const runs = useQuery({
    queryKey: ["runs"],
    queryFn: () => api.runs(),
    refetchInterval: (query) =>
      query.state.data?.some((run) => !terminalStates.has(run.state))
        ? isDemoMode
          ? 750
          : 2_000
        : false,
  });

  const scenarios = useQuery({ queryKey: ["scenarios"], queryFn: api.scenarios });

  const createRun = useMutation({
    mutationFn: () => {
      const selected = scenario || scenarios.data?.[0]?.id;
      if (!selected) throw new Error("Select a scenario");
      return api.createRun(selected, `web-${crypto.randomUUID()}`);
    },
    onSuccess: async (run) => {
      await queryClient.invalidateQueries({ queryKey: ["runs"] });
      navigate(`/runs/${run.id}`);
    },
  });

  const firstPage = runs.data ?? [];
  const hasMore = extraHasMore ?? firstPage.length >= PAGE_SIZE;
  const seenIds = new Set(firstPage.map((item) => item.id));
  const allRuns = [...firstPage, ...extraRuns.filter((item) => !seenIds.has(item.id))];

  async function loadMore() {
    setLoadingMore(true);
    try {
      const next = await api.runs({ limit: PAGE_SIZE, offset: allRuns.length });
      setExtraRuns((current) => [...current, ...next]);
      setExtraHasMore(next.length >= PAGE_SIZE);
    } finally {
      setLoadingMore(false);
    }
  }

  const visible = allRuns
    .filter((run) => {
      const value = search.toLowerCase();
      const matchesText =
        run.id.toLowerCase().includes(value) || run.scenario_id.toLowerCase().includes(value);
      const matchesState =
        filter === "ALL" ||
        (filter === "NEEDS_ATTENTION" ? attentionStates.has(run.state) : run.state === filter);
      return matchesText && matchesState;
    })
    .sort((left, right) => {
      const priority = (state: RunState) =>
        state === "AWAITING_REPAIR_APPROVAL" ? 0 : terminalStates.has(state) ? 2 : 1;
      return (
        priority(left.state) - priority(right.state) ||
        new Date(right.updated_at).getTime() - new Date(left.updated_at).getTime()
      );
    });

  const needsReview = allRuns.filter((run) => run.state === "AWAITING_REPAIR_APPROVAL").length;
  const running = allRuns.filter(
    (run) => !terminalStates.has(run.state) && run.state !== "AWAITING_REPAIR_APPROVAL",
  ).length;
  const completed = allRuns.filter((run) => run.state === "COMPLETED").length;
  const unsuccessful = allRuns.filter((run) => attentionStates.has(run.state)).length;

  function submit(event: FormEvent) {
    event.preventDefault();
    createRun.mutate();
  }

  return (
    <AppShell>
      <header className="runs-hero">
        <div className="runs-hero-inner">
          <div className="runs-hero-top">
            <div className="runs-hero-copy">
              <span className="hero-eyebrow">
                <span className="hero-eyebrow-dot" />
                {isDemoMode ? "Interactive Replay Console" : "Durable SRE Control Plane"}
              </span>
              <h1>Incident runs</h1>
              <p>
                Reproduce controlled failures, collect SHA-256 verified telemetry, require human
                approval, and validate patches in an isolated Docker sandbox.
              </p>
            </div>
            <div className="runs-hero-cta">
              <button
                className="button button-primary button-hero"
                type="button"
                onClick={() => setShowCreate(true)}
              >
                <Play size={16} />{" "}
                {isDemoMode ? "Start demo investigation" : "Start investigation"}
              </button>
              <span className="hero-cta-note">
                {scenarios.data?.length ?? 4} fault scenarios · 7 mandatory sandbox gates
              </span>
            </div>
          </div>
          <div className="pipeline-bar" aria-label="Execution pipeline and trust boundaries">
            <span className="pipeline-step">
              <Workflow size={14} /> Temporal Replay
            </span>
            <ArrowRight className="pipeline-arrow" size={13} />
            <span className="pipeline-step">
              <Lock size={14} /> SHA-256 Evidence
            </span>
            <ArrowRight className="pipeline-arrow" size={13} />
            <span className="pipeline-step">
              <Cpu size={14} /> Cited Diagnosis
            </span>
            <ArrowRight className="pipeline-arrow" size={13} />
            <span className="pipeline-step highlight-amber">
              <ShieldCheck size={14} /> Human Approval
            </span>
            <ArrowRight className="pipeline-arrow" size={13} />
            <span className="pipeline-step highlight-green">
              <Box size={14} /> Isolated Sandbox
            </span>
          </div>
        </div>
      </header>
      <div className="page-content">
        <section className="queue-summary" aria-label="Run summary">
          <button
            type="button"
            className={`queue-stat accent-warning${filter === "AWAITING_REPAIR_APPROVAL" ? " active" : ""}`}
            onClick={() =>
              setFilter((current) =>
                current === "AWAITING_REPAIR_APPROVAL" ? "ALL" : "AWAITING_REPAIR_APPROVAL",
              )
            }
          >
            <span className="queue-stat-head">
              <span>Needs review</span>
              <span className="queue-stat-icon tone-warning"><ShieldAlert size={14} /></span>
            </span>
            <strong>{needsReview}</strong>
            <span className="queue-stat-note">Awaiting human gate</span>
          </button>
          <div className="queue-stat accent-active">
            <span className="queue-stat-head">
              <span>In progress</span>
              <span className="queue-stat-icon tone-active"><Clock3 size={14} /></span>
            </span>
            <strong>{running}</strong>
            <span className="queue-stat-note">Active Temporal runs</span>
          </div>
          <button
            type="button"
            className={`queue-stat accent-success${filter === "COMPLETED" ? " active" : ""}`}
            onClick={() => setFilter((current) => (current === "COMPLETED" ? "ALL" : "COMPLETED"))}
          >
            <span className="queue-stat-head">
              <span>Completed</span>
              <span className="queue-stat-icon tone-success"><CheckCircle2 size={14} /></span>
            </span>
            <strong>{completed}</strong>
            <span className="queue-stat-note">7/7 sandbox verified</span>
          </button>
          <button
            type="button"
            className={`queue-stat accent-danger${filter === "NEEDS_ATTENTION" ? " active" : ""}`}
            onClick={() =>
              setFilter((current) => (current === "NEEDS_ATTENTION" ? "ALL" : "NEEDS_ATTENTION"))
            }
          >
            <span className="queue-stat-head">
              <span>Needs attention</span>
              <span className="queue-stat-icon tone-danger"><AlertTriangle size={14} /></span>
            </span>
            <strong>{unsuccessful}</strong>
            <span className="queue-stat-note">Fail-closed or rejected</span>
          </button>
        </section>
        <section className="runs-surface" aria-label="Run history">
          <div className="toolbar surface-toolbar" aria-label="Run filters">
            <label className="search-field">
              <Search size={16} />
              <span className="sr-only">Search runs</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by scenario or run ID"
              />
            </label>
            <label className="select-field">
              <span>State</span>
              <select value={filter} onChange={(event) => setFilter(event.target.value as RunFilter)}>
                <option value="ALL">All states</option>
                <option value="NEEDS_ATTENTION">Needs attention</option>
                {Object.entries(stateLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="icon-button"
              type="button"
              aria-label="Refresh runs"
              onClick={() => {
                setExtraRuns([]);
                setExtraHasMore(null);
                void runs.refetch();
              }}
            >
              <RefreshCw size={16} />
            </button>
            <span className="surface-count">{visible.length} shown</span>
          </div>

          {runs.isLoading ? <PageLoader label="Loading incident runs" /> : null}
          {runs.error ? <div className="surface-pad"><ErrorState error={runs.error} /></div> : null}
          {!runs.isLoading && !runs.error && visible.length === 0 ? (
            <div className="surface-pad">
              <EmptyState
                icon={<Activity size={24} />}
                title="No incident runs found"
                detail="Start an investigation to reproduce the fixture and collect attributable evidence."
              />
            </div>
          ) : null}
          {visible.length ? (
            <div className="table-scroll">
              <table className="runs-table">
                <thead>
                  <tr>
                    <th>Investigation</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Pinned commit</th>
                    <th>Updated</th>
                    <th><span className="sr-only">Open</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((run) => (
                    <tr key={run.id}>
                      <td>
                        <Link className="run-name" to={`/runs/${run.id}`}>
                          {humanize(run.scenario_id)}
                        </Link>
                        <span className="cell-secondary">
                          {shortId(run.id)} · v{run.scenario_version}
                          {isDemoReplayRun(run.id) ? " · guided replay" : ""}
                        </span>
                      </td>
                      <td>
                        <StatusBadge value={run.state} label={stateLabels[run.state]} />
                      </td>
                      <td>
                        <RunProgress state={run.state} />
                      </td>
                      <td>
                        <span className="commit-pill">
                          <GitCommitHorizontal size={13} />
                          <code>{shortId(run.pinned_commit)}</code>
                        </span>
                      </td>
                      <td>{formatDate(run.updated_at)}</td>
                      <td>
                        <Link className="row-link" to={`/runs/${run.id}`} aria-label={`Open run ${run.id}`}>
                          <ChevronRight size={18} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
        {visible.length && hasMore ? (
          <div className="pagination-bar">
            <span className="muted-copy">Showing {allRuns.length} runs</span>
            <button className="button" type="button" disabled={loadingMore} onClick={() => void loadMore()}>
              {loadingMore ? "Loading…" : "Load older runs"}
            </button>
          </div>
        ) : null}
      </div>

      {showCreate ? (
        <CreateRunModal
          scenarios={scenarios.data}
          scenario={scenario}
          setScenario={setScenario}
          createRun={createRun}
          onSubmit={submit}
          onClose={() => setShowCreate(false)}
        />
      ) : null}
    </AppShell>
  );
}
