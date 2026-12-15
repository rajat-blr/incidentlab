import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, ChevronRight, Play, RefreshCw, Search } from "lucide-react";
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
      <header className="topbar">
        <div>
          <h1>Incident runs</h1>
          <p>Investigations, repair decisions, and verification outcomes.</p>
        </div>
        <button className="button button-primary" type="button" onClick={() => setShowCreate(true)}>
          <Play size={16} /> {isDemoMode ? "Start demo investigation" : "Start investigation"}
        </button>
      </header>
      <div className="page-content">
        <section className="queue-summary" aria-label="Run summary">
          <button
            type="button"
            className={filter === "AWAITING_REPAIR_APPROVAL" ? "queue-stat active" : "queue-stat"}
            onClick={() =>
              setFilter((current) =>
                current === "AWAITING_REPAIR_APPROVAL" ? "ALL" : "AWAITING_REPAIR_APPROVAL",
              )
            }
          >
            <strong>{needsReview}</strong>
            <span>Needs review</span>
          </button>
          <div className="queue-stat">
            <strong>{running}</strong>
            <span>In progress</span>
          </div>
          <button
            type="button"
            className={filter === "COMPLETED" ? "queue-stat active" : "queue-stat"}
            onClick={() => setFilter((current) => (current === "COMPLETED" ? "ALL" : "COMPLETED"))}
          >
            <strong>{completed}</strong>
            <span>Completed</span>
          </button>
          <button
            type="button"
            className={filter === "NEEDS_ATTENTION" ? "queue-stat active" : "queue-stat"}
            onClick={() =>
              setFilter((current) => (current === "NEEDS_ATTENTION" ? "ALL" : "NEEDS_ATTENTION"))
            }
          >
            <strong>{unsuccessful}</strong>
            <span>Needs attention</span>
          </button>
        </section>
        <section className="toolbar" aria-label="Run filters">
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
        </section>

        {runs.isLoading ? <PageLoader label="Loading incident runs" /> : null}
        {runs.error ? <ErrorState error={runs.error} /> : null}
        {!runs.isLoading && !runs.error && visible.length === 0 ? (
          <EmptyState
            icon={<Activity size={24} />}
            title="No incident runs found"
            detail="Start an investigation to reproduce the fixture and collect attributable evidence."
          />
        ) : null}
        {visible.length ? (
          <>
            <div className="table-wrap">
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
                      <td><code>{shortId(run.pinned_commit)}</code></td>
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
            {hasMore ? (
              <div className="pagination-bar">
                <span className="muted-copy">Showing {allRuns.length} runs</span>
                <button className="button" type="button" disabled={loadingMore} onClick={() => void loadMore()}>
                  {loadingMore ? "Loading…" : "Load older runs"}
                </button>
              </div>
            ) : null}
          </>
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
