import { Router } from "express";
import rateLimit from "express-rate-limit";
import { mediaReport, mediaReportQuery } from "../lib/media-buyer-report";
import { authorizeMediaBuyerService, projectMediaBuyerServiceReport, type ServiceEnvironment } from "../lib/media-buyer-service";

export function createAiMediaBuyerServiceRoutes(dependencies: {
  readReport?: typeof mediaReport;
  environment?: () => ServiceEnvironment;
} = {}) {
  const router = Router();
  router.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); next(); });
  router.use(rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false }));
  router.use((req, res, next) => {
    if (req.method !== "GET") { res.setHeader("Allow", "GET"); res.status(405).json({ success: false, error: "Lecture GET uniquement." }); return; }
    next();
  });
  router.get("/v1/report", async (req, res) => {
    const storeId = authorizeMediaBuyerService({ authorization: req.get("authorization"), storeId: req.get("x-ai-media-buyer-store-id") }, dependencies.environment?.());
    const query = mediaReportQuery.parse(req.query);
    const report = await (dependencies.readReport || mediaReport)(query);
    res.json({ success: true, data: projectMediaBuyerServiceReport(storeId, report) });
  });
  return router;
}
export const aiMediaBuyerServiceRoutes = createAiMediaBuyerServiceRoutes();
