import { emptyMediaCounts, type MediaConnection, type MediaReport } from "@imad-store/shared";
// Public synthetic examples only. Never reads configuration, browser sessions, Meta or store APIs.
const accountId = "900000000000001";
const exampleDay = "2026-11-24";
const cfg: MediaConnection = {
  revision: 1,
  connected: true,
  accountId,
  accountName: "Compte fictif · API simulée",
  currency: "MAD",
  timeZone: "Africa/Casablanca",
  today: "2026-11-28",
  targetCents: 5000,
  lastSyncAt: "2026-11-28T09:00:00Z",
  lastError: null,
  syncing: false,
  mfaEnabled: false,
  canManage: false,
};
const ads = [
  {
    ...emptyMediaCounts(),
    adId: "900000000000011",
    adName: "Abaya · Exemple fictif",
    campaignId: "900000000000021",
    campaignName: "Collection A · Fictive",
    adsetId: "900000000000031",
    adsetName: "Ensemble A · Fictif",
    attributed: 12,
    confirmed: 11,
    delivered: 6,
    cancelled: 2,
    returned: 1,
    inDelivery: 2,
    awaiting: 1,
    mature: 12,
    spend: "300.000000",
    costPerDelivered: "50.000000",
  },
  {
    ...emptyMediaCounts(),
    adId: "900000000000012",
    adName: "Cape · Exemple fictif",
    campaignId: "900000000000022",
    campaignName: "Collection B · Fictive",
    adsetId: "900000000000032",
    adsetName: "Ensemble B · Fictif",
    attributed: 8,
    confirmed: 7,
    delivered: 4,
    cancelled: 1,
    returned: 1,
    inDelivery: 2,
    mature: 6,
    spend: "200.000000",
    costPerDelivered: "50.000000",
  },
];
export function mediaReviewReport(params: Record<string, unknown> = {}): MediaReport {
  const from = String(params.from || "2026-11-22"),
    to = String(params.to || cfg.today);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(to) ||
    from > to ||
    (Date.parse(to) - Date.parse(from)) / 86400000 >= 90 ||
    to > cfg.today
  )
    throw new Error(
      "Choisissez une période de 1 à 90 jours, au plus tard le 28 novembre 2026 pour cet exemple figé.",
    );
  const hasExample = from <= exampleDay && to >= exampleDay;
  const campaignAds = hasExample
    ? ads.filter((a) => !params.campaignId || a.campaignId === params.campaignId)
    : [];
  const rows = campaignAds.filter(
    (a) =>
      (!params.adsetId || a.adsetId === params.adsetId) && (!params.adId || a.adId === params.adId),
  );
  const counts = emptyMediaCounts();
  for (const row of rows)
    for (const key of Object.keys(counts) as (keyof typeof counts)[]) counts[key] += row[key];
  const spend = rows.reduce((sum, a) => sum + Number(a.spend), 0).toFixed(6);
  return {
    from,
    to,
    timeZone: cfg.timeZone,
    currency: "MAD",
    accountId,
    checkedAt: cfg.lastSyncAt!,
    targetCents: cfg.targetCents,
    coverage: { complete: true, missingDays: 0, oldestSyncAt: cfg.lastSyncAt },
    unknown: {
      ...emptyMediaCounts(),
      attributed: hasExample ? 2 : 0,
      delivered: hasExample ? 1 : 0,
    },
    unknownWithAdId: 0,
    totals: {
      ...counts,
      spend,
      costPerDelivered: counts.delivered ? (Number(spend) / counts.delivered).toFixed(6) : null,
    },
    ads: rows,
    choices: ads,
    collectedRevenue: null,
    recommendations: campaignAds.map((a) => ({
      campaignId: a.campaignId,
      campaignName: a.campaignName,
      action: "test",
      reasons: ["few_deliveries"],
      counts: a,
      spend: a.spend,
      costPerDelivered: a.costPerDelivered,
    })),
  };
}
export const mediaReviewApi = {
  async get<T>(path: string, options?: { params?: Record<string, unknown>; signal?: AbortSignal }) {
    options?.signal?.throwIfAborted();
    const value =
      path === "/media-buyer/connection"
        ? cfg
        : path === "/media-buyer/report"
          ? mediaReviewReport(options?.params)
          : null;
    if (!value) throw new Error("Route indisponible dans la démonstration.");
    return { data: { data: structuredClone(value) } as T };
  },
  async post(): Promise<never> {
    throw new Error("Démonstration en lecture seule.");
  },
  async put(): Promise<never> {
    throw new Error("Démonstration en lecture seule.");
  },
};
