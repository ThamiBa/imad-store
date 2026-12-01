import { createHash, timingSafeEqual } from "node:crypto";
import { type MediaCounts, type MediaReport } from "@imad-store/shared";
import { AppError } from "../middleware/error.middleware";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export type ServiceEnvironment = Record<string, string | undefined>;
/** One store deployment, one expiring read capability. No admin JWT or Meta key is accepted. */
export function authorizeMediaBuyerService(
  headers: { authorization?: string; storeId?: string },
  env: ServiceEnvironment = process.env,
  now = Date.now(),
): string {
  const storeId = env.AI_MEDIA_BUYER_STORE_ID;
  const digest = env.AI_MEDIA_BUYER_SERVICE_KEY_SHA256;
  const expires = Date.parse(env.AI_MEDIA_BUYER_SERVICE_EXPIRES_AT || "");
  if (!storeId || !uuid.test(storeId) || !digest || !/^[a-f0-9]{64}$/.test(digest) ||
      !Number.isFinite(expires) || expires <= now || expires > now + 90 * 86400000 ||
      (env.STORE_INSTANCE_ID && env.STORE_INSTANCE_ID !== storeId))
    throw new AppError("Accès de lecture service non configuré ou expiré.", 503);
  const token = headers.authorization?.match(/^Bearer ([A-Za-z0-9_-]{43,128})$/)?.[1];
  // Hash all supplied candidates before comparing fixed-size values; never log the candidate.
  const supplied = createHash("sha256").update(token || "").digest();
  if (!token || !timingSafeEqual(supplied, Buffer.from(digest, "hex")) || headers.storeId !== storeId)
    throw new AppError("Accès de lecture service refusé.", 401);
  return storeId;
}
const keys: (keyof MediaCounts)[] = ["attributed", "confirmed", "delivered", "cancelled", "returned", "returning", "inDelivery", "awaiting", "review", "mature"];
const counts = (row: MediaCounts) => Object.fromEntries(keys.map(key => [key, row[key]])) as MediaCounts;
/** Explicit projection: no order records, names, contacts, recommendations or raw DB objects. */
export function projectMediaBuyerServiceReport(storeId: string, report: MediaReport) {
  if (report.ads.length > 2000) throw new AppError("Rapport trop volumineux pour cet accès de service.", 422);
  return {
    contract: "imad-media-buyer.v1" as const,
    storeId,
    checkedAt: report.checkedAt,
    period: { from: report.from, to: report.to, timeZone: report.timeZone },
    currency: report.currency,
    accountId: report.accountId,
    coverage: { complete: report.coverage.complete, missingDays: report.coverage.missingDays, oldestSyncAt: report.coverage.oldestSyncAt },
    totals: { ...counts(report.totals), spend: report.totals.spend, costPerDelivered: report.totals.costPerDelivered },
    unknown: counts(report.unknown),
    unknownWithAdId: report.unknownWithAdId,
    ads: report.ads.map(ad => ({ campaignId: ad.campaignId, adsetId: ad.adsetId, adId: ad.adId,
      ...counts(ad), spend: ad.spend, costPerDelivered: ad.costPerDelivered })),
    collectedRevenue: null,
    productCosts: null,
    shippingCosts: null,
    refunds: null,
    fees: null,
  };
}
