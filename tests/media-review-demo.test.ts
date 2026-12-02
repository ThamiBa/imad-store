import { test } from "node:test";
import assert from "node:assert/strict";
import { mediaReviewReport, mediaReviewApi } from "../apps/web/src/lib/media-review-demo";
test("Public review uses only synthetic records; ID and date filters really change the example", async () => {
  const before = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("External read forbidden");
  };
  try {
    const all = mediaReviewReport();
    assert.equal(all.totals.spend, "500.000000");
    assert.equal(all.totals.delivered, 10);
    assert.equal(all.totals.costPerDelivered, "50.000000");
    const first = mediaReviewReport({ campaignId: all.ads[0].campaignId });
    assert.equal(first.ads.length, 1);
    assert.equal(first.totals.spend, "300.000000");
    const none = mediaReviewReport({ from: "2026-11-25", to: "2026-11-28" });
    assert.equal(none.totals.spend, "0.000000");
    assert.equal(none.totals.costPerDelivered, null);
    const bad = mediaReviewReport({ adId: "not-in-demo" });
    assert.equal(bad.ads.length, 0);
    const cfg = await mediaReviewApi.get<{ data: { canManage: boolean; accountId: string } }>(
      "/media-buyer/connection",
    );
    assert.equal(cfg.data.data.canManage, false);
    assert.equal(cfg.data.data.accountId, "900000000000001");
    await assert.rejects(mediaReviewApi.post());
    await assert.rejects(mediaReviewApi.put());
    assert.throws(() => mediaReviewReport({ from: "2026-01-01", to: "2026-11-28" }));
  } finally {
    globalThis.fetch = before;
  }
});
