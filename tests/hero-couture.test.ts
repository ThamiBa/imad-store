import { test } from "node:test";
import assert from "node:assert/strict";
import { coutureIndex, coutureSlots } from "../apps/web/src/lib/hero-couture";

test("Couture keeps three distinct real products around the central identity, including wraparound", () => {
  for (let count = 1; count <= 8; count++)
    for (let position = -10; position < 15; position++) {
      const slots = coutureSlots(position, count);
      assert.equal(slots.length, Math.min(3, count));
      assert.equal(new Set(slots.map((s) => s.index)).size, slots.length);
      assert.equal(slots[0].index, coutureIndex(position, count));
      assert.equal(slots[0].slot, 0);
      assert.ok(slots.every((s) => s.index >= 0 && s.index < count));
    }
  assert.deepEqual(coutureSlots(0, 0), []);
});

test("A newly selected fourth product reaches centre in merchant order without a generated scene", () => {
  const ids = ["grey", "brown", "shawl", "new-product"];
  assert.equal(ids[coutureSlots(3, ids.length)[0].index], "new-product");
  assert.deepEqual(
    coutureSlots(3, ids.length).map((s) => ids[s.index]),
    ["new-product", "grey", "shawl"],
  );
  assert.equal(ids[coutureSlots(4, ids.length)[0].index], "grey");
});
