import { QUEUE_SOURCES } from "../../pipelines/registry.js";
import { startPipelineWorker } from "../../shared/worker.js";
import { discoverExecutive, discoverHouse, discoverSenate } from "./discover.js";
import { parseNextPoliticiansQueueItem } from "./pipeline.js";

const HOUR = 3_600_000;

export function startPoliticiansWorker() {
  const sources = [
    { name: "house", everyMs: 0, run: () => discoverHouse([new Date().getUTCFullYear(), new Date().getUTCFullYear() - 1]), due: 0 },
    { name: "senate", everyMs: HOUR, run: discoverSenate, due: 0 },
    { name: "executive", everyMs: 3 * HOUR, run: discoverExecutive, due: 0 },
  ];

  return startPipelineWorker({
    name: "investigate/politicians",
    envPrefix: "POLITICIANS",
    backfillPipelineId: "politicians",
    sourceTypes: [...QUEUE_SOURCES.investigatePoliticians],
    defaults: { enqueueEveryMs: 180_000, parsePollMs: 3_000, parseThrottleMs: 200, parseConcurrency: 4 },
    // One source being down must not hold up the others.
    enqueue: async () => {
      await Promise.all(
        sources
          .filter((s) => Date.now() >= s.due)
          .map(async (s) => {
            s.due = Date.now() + s.everyMs;
            try {
              const queued = await s.run();
              if (queued) console.log(`politicians_enqueue ${s.name} queued=${queued}`);
            } catch (e) {
              console.warn("politicians_discovery_failed", s.name, e instanceof Error ? e.message : e);
            }
          }),
      );
    },
    parseNext: async () => {
      const r = await parseNextPoliticiansQueueItem();
      if (r.processed === false && r.reason === "no_work") return { processed: false, reason: "no_work" };
      return { processed: true };
    },
  });
}
