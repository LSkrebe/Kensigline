/**
 * Scheduled member and subscriber email. See backend/src/lifecycle/README.md.
 *
 *   node dist/scripts/run-lifecycle.js follow-alerts | weekly | win-back | weekly-funnel | index-now
 */
import "../load-env.js";
import { attributionReportRecipient } from "../attribution/daily-report.js";
import { runFollowAlerts, runWeeklyEmail, runWinBack } from "../lifecycle/jobs.js";
import { sendWeeklyFunnel } from "../lifecycle/weekly-funnel.js";
import { pingIndexNow } from "../public/index-now.js";

const jobs: Record<string, () => Promise<unknown>> = {
  "follow-alerts": () => runFollowAlerts(),
  weekly: () => runWeeklyEmail(),
  "win-back": () => runWinBack(),
  "weekly-funnel": () => sendWeeklyFunnel(attributionReportRecipient()),
  "index-now": () => pingIndexNow(),
};

const name = process.argv[2] ?? "";
const job = jobs[name];
if (!job) {
  console.error(`Usage: run-lifecycle <${Object.keys(jobs).join("|")}>`);
  process.exit(2);
}
try {
  console.log(`[lifecycle] ${name}`, await job());
  process.exit(0);
} catch (err) {
  console.error(`[lifecycle] ${name} failed`, err instanceof Error ? err.message : err);
  process.exit(1);
}
