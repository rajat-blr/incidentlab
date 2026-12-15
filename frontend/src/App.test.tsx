import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { App, DiffViewer } from "./App";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

function jsonResponse(value: unknown) {
  return new Response(JSON.stringify(value), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function renderApp(path = "/runs") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("IncidentLab frontend", () => {
  it("shows stock observations for cached mutation incidents even without an HTTP error", async () => {
    const run = {
      schema_version: 1, id: "88888888-8888-5888-8888-888888888888",
      scenario_id: "mutation-response-cache", scenario_version: 1,
      pinned_commit: "a".repeat(40), workflow_id: "cache-run", state: "COMPLETED",
      created_at: "2026-10-09T05:00:00Z", updated_at: "2026-10-09T05:01:00Z",
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith(`/api/runs/${run.id}`)) return jsonResponse(run);
      if (url.endsWith(`/api/runs/${run.id}/events`)) return jsonResponse([{
        id: "cache-observation", run_id: run.id, kind: "reproduction_recorded", actor: "worker",
        correlation_id: "cache-1", created_at: run.created_at,
        details: { statuses: [200, 200], failure: null,
          responses: [{ remaining_inventory: 9 }, { remaining_inventory: 9 }] },
      }]);
      if (url.includes(`/api/runs/${run.id}/`)) return jsonResponse([]);
      throw new Error(`Unexpected request: ${url}`);
    });
    renderApp(`/runs/${run.id}`);
    expect(await screen.findByText("9 → 9")).toBeInTheDocument();
    expect(screen.getByText("Repeated stock value")).toBeInTheDocument();
  });

  it("renders durable run state from the API", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/scenarios")) return jsonResponse([]);
      if (url.endsWith("/api/runs")) {
        return jsonResponse([
          {
            schema_version: 1,
            id: "11111111-1111-1111-1111-111111111111",
            scenario_id: "pool-exhaustion",
            scenario_version: 1,
            pinned_commit: "a".repeat(40),
            workflow_id: "incidentlab-run-1",
            state: "AWAITING_REPAIR_APPROVAL",
            created_at: "2026-09-25T05:00:00Z",
            updated_at: "2026-09-25T05:01:00Z",
          },
        ]);
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    renderApp();
    expect(await screen.findByText("Pool exhaustion")).toBeInTheDocument();
    expect(screen.getAllByText("Awaiting approval").length).toBeGreaterThan(0);
  });

  it("renders model-provided diff text without interpreting markup", () => {
    render(<DiffViewer diff={'diff --git a/x b/x\n+<script>alert("x")</script>\n'} />);
    expect(screen.getByText('+<script>alert("x")</script>')).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();
  });

  it("opens the approval checkpoint on the overview without tab hunting", async () => {
    const run = {
      schema_version: 1,
      id: "11111111-1111-1111-1111-111111111111",
      scenario_id: "inventory-underflow",
      scenario_version: 1,
      pinned_commit: "a".repeat(40),
      workflow_id: "incidentlab-run-1",
      state: "AWAITING_REPAIR_APPROVAL",
      created_at: "2026-09-25T05:00:00Z",
      updated_at: "2026-09-25T05:01:00Z",
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith(`/api/runs/${run.id}`)) return jsonResponse(run);
      if (url.includes(`/api/runs/${run.id}/`)) return jsonResponse([]);
      throw new Error(`Unexpected request: ${url}`);
    });
    renderApp(`/runs/${run.id}`);
    expect(await screen.findByRole("dialog", { name: "Generate a bounded repair?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve repair generation" })).toBeEnabled();
    expect(screen.getByText("Review the diagnosis before generating a repair")).toBeInTheDocument();
  });

  it("surfaces diagnosis failure details and non-pending verification state on failed runs", async () => {
    const run = {
      schema_version: 1,
      id: "22222222-2222-5222-8222-222222222222",
      scenario_id: "inventory-underflow",
      scenario_version: 1,
      pinned_commit: "b".repeat(40),
      workflow_id: "incidentlab-run-2",
      state: "FAILED",
      created_at: "2026-10-09T05:00:00Z",
      updated_at: "2026-10-09T05:01:00Z",
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith(`/api/runs/${run.id}`)) return jsonResponse(run);
      if (url.endsWith(`/api/runs/${run.id}/events`)) {
        return jsonResponse([
          {
            id: "ev-rej",
            run_id: run.id,
            kind: "diagnosis_rejected",
            actor: "worker",
            correlation_id: "c-1",
            created_at: run.updated_at,
            details: {
              category: "DiagnosisError",
              detail: "gap evidence cannot support a hypothesis: ['ev-gap']",
            },
          },
        ]);
      }
      if (url.includes(`/api/runs/${run.id}/`)) return jsonResponse([]);
      throw new Error(`Unexpected request: ${url}`);
    });
    renderApp(`/runs/${run.id}`);
    expect(await screen.findByText("Diagnosis failed validation")).toBeInTheDocument();
    expect(screen.getByText(/gap evidence cannot support a hypothesis/)).toBeInTheDocument();
    expect(screen.getByText("Not reached")).toBeInTheDocument();
  });
});
