import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOgeRow } from "./oge.js";

const link = "https://extapps2.oge.gov/201/Presiden.nsf/PAS+Index/2BF9/$FILE/Donald-J-Trump-08.12.2026-278T.pdf";
test("only downloadable transaction reports are taken from the White House index", () => {
  assert.deepEqual(parseOgeRow({ type: `<a href='${link}'>278 Transaction</a>`, name: " Trump, Donald J " }), { pdf_url: link, name: "Trump, Donald J" });
  for (const type of [`Termination (<a href='${link}'>view</a>)`.replace("278T", "Term"), "Presidential Candidate (<a href='https://x/201 Request?OpenForm'>Request this Document</a>)", "278 Transaction"]) assert.equal(parseOgeRow({ type }), null, type);
});
