import assert from "node:assert/strict";
import { test } from "node:test";
import { parseQuestions, readAnswer } from "./ai-visibility.js";

test("the question list skips notes and blank lines", () => {
  assert.deepEqual(parseQuestions("# buying\n\nbuying | Best tracker?\n  delay |  How late are filings?  \n# old | Skip me?"), [
    { topic: "buying", question: "Best tracker?" },
    { topic: "delay", question: "How late are filings?" },
  ]);
});

test("pages cited in the answer are kept apart from pages only looked at", () => {
  const read = readAnswer({
    output: [
      { type: "web_search_call", action: { queries: ["congress trades tracker", "pelosi trades"], sources: [{ url: "https://a.example" }] } },
      {
        type: "message",
        content: [
          { type: "output_text", text: "One is free.", annotations: [{ type: "url_citation", url: "https://b.example/x" }, { type: "file_citation" }] },
        ],
      },
    ],
  });
  assert.deepEqual(read, {
    text: "One is free.",
    searches: ["congress trades tracker", "pelosi trades"],
    cited: ["https://b.example/x"],
    consulted: ["https://a.example"],
  });
  assert.deepEqual(readAnswer(null), { text: "", searches: [], cited: [], consulted: [] });
});
