import { test } from "node:test";
import assert from "node:assert/strict";
import { isRetentionWindow } from "../worker/retention";

test("the 02:00 UTC feed run also applies retention", () => {
  assert.equal(isRetentionWindow(Date.UTC(2027, 0, 5, 2, 0)), true);
  assert.equal(isRetentionWindow(Date.UTC(2027, 0, 5, 2, 14, 59)), true);
  assert.equal(isRetentionWindow(Date.UTC(2027, 0, 5, 2, 15)), false);
  assert.equal(isRetentionWindow(Date.UTC(2027, 0, 5, 1, 45)), false);
  assert.equal(isRetentionWindow(Date.UTC(2027, 0, 5, 14, 0)), false);
});
