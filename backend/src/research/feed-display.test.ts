import test from "node:test";
import assert from "node:assert/strict";
import { formatCompanyDisplayName } from "./feed-display.js";

const names: Record<string, string> = {
  "DELTA AIR LINES, INC.": "Delta Air Lines",
  "VERISIGN INC/CA": "Verisign",
  "CAPITAL ONE FINANCIAL CORP": "Capital One Financial",
  "AMAZON COM INC": "Amazon.com",
  "ROCKWELL AUTOMATION, INC": "Rockwell Automation",
  "INTERNATIONAL PAPER CO /NEW/": "International Paper",
  "JPMORGAN CHASE & CO": "JPMorgan Chase & Co",
  "ELI LILLY & Co": "Eli Lilly & Co",
  "HARLEY-DAVIDSON, INC.": "Harley-Davidson",
  "EXACT SCIENCES CORP COM": "Exact Sciences",
  "ARM HOLDINGS PLC /UK": "Arm Holdings",
  "ALEXANDER & BALDWIN INC NEW": "Alexander & Baldwin",
  "MARSH &amp; MCLENNAN COMPANIES, INC.": "Marsh & McLennan Companies",
  "AMC ENTERTAINMENT HOLDINGS, INC.": "AMC Entertainment Holdings",
  "BANK OF AMERICA CORP /DE/": "Bank of America",
  "NVIDIA CORP": "Nvidia",
  "Apple Inc.": "Apple Inc.",
  "Charter Communications, Inc. /MO/": "Charter Communications, Inc.",
};

for (const [legal, shown] of Object.entries(names)) {
  test(`${legal} is shown as ${shown}`, () => assert.equal(formatCompanyDisplayName(legal), shown));
}
