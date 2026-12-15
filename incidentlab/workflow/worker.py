"""Temporal worker process for IncidentLab runs."""

import asyncio
import logging
import os
from pathlib import Path

from temporalio.client import Client
from temporalio.worker import Worker

from incidentlab.workflow.activities import (
    collect_evidence_placeholder,
    diagnose_placeholder,
    finalize_verification,
    generate_repair_placeholder,
    report_placeholder,
    reproduce_incident_activity,
    transition_run_activity,
)
from incidentlab.workflow.incident import IncidentWorkflow

TASK_QUEUE = "incidentlab-runs-v1"
READY_MARKER = Path(os.environ.get("WORKER_READY_FILE", "/tmp/worker-ready"))
LOGGER = logging.getLogger("incidentlab.worker")


async def connect_with_retry(address: str, *, max_attempts: int = 15) -> Client:
    delay = 1.0
    for attempt in range(1, max_attempts + 1):
        try:
            return await Client.connect(address)
        except Exception as error:
            if attempt == max_attempts:
                raise
            LOGGER.warning(
                "temporal connection attempt %d/%d to %s failed (%s); retrying in %.1fs",
                attempt,
                max_attempts,
                address,
                type(error).__name__,
                delay,
            )
            await asyncio.sleep(delay)
            delay = min(delay * 1.5, 5.0)
    raise RuntimeError("unreachable")


async def run_worker() -> None:
    address = os.environ.get("TEMPORAL_ADDRESS", "temporal:7233")
    LOGGER.info("connecting worker to Temporal at %s (queue=%s)", address, TASK_QUEUE)
    client = await connect_with_retry(address)
    worker = Worker(
        client,
        task_queue=TASK_QUEUE,
        workflows=[IncidentWorkflow],
        activities=[
            transition_run_activity,
            reproduce_incident_activity,
            collect_evidence_placeholder,
            diagnose_placeholder,
            generate_repair_placeholder,
            finalize_verification,
            report_placeholder,
        ],
    )
    READY_MARKER.write_text("ready\n", encoding="utf-8")
    LOGGER.info("worker ready on task queue %s", TASK_QUEUE)
    try:
        await worker.run()
    finally:
        READY_MARKER.unlink(missing_ok=True)


def main() -> None:
    logging.basicConfig(
        level=os.environ.get("LOG_LEVEL", "INFO"),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    asyncio.run(run_worker())


if __name__ == "__main__":
    main()
