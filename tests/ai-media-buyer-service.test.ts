import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import express from "express";
import "express-async-errors";
import request from "supertest";
import { type MediaReport } from "@imad-store/shared";
import { authorizeMediaBuyerService, projectMediaBuyerServiceReport } from "../backend/src/lib/media-buyer-service";
import { createAiMediaBuyerServiceRoutes } from "../backend/src/routes/ai-media-buyer-service.routes";
import { errorMiddleware } from "../backend/src/middleware/error.middleware";
const storeId = "11111111-1111-4111-8111-111111111111", token = "synthetic-test-credential-" + "x".repeat(32);
const environment = () => ({ AI_MEDIA_BUYER_STORE_ID: storeId, AI_MEDIA_BUYER_SERVICE_KEY_SHA256: createHash("sha256").update(token).digest("hex"), AI_MEDIA_BUYER_SERVICE_EXPIRES_AT: new Date(Date.now()+86400000).toISOString() });
const count = { attributed: 10, confirmed: 8, delivered: 7, cancelled: 0, returned: 1, returning: 0, inDelivery: 0, awaiting: 2, review: 0, mature: 8 };
const empty = Object.fromEntries(Object.keys(count).map(k=>[k,0]));
const fixture = { from:"2026-11-01", to:"2026-11-30", timeZone:"Africa/Casablanca", checkedAt:new Date().toISOString(), currency:"MAD", accountId:"12345", targetCents:5000, coverage:{complete:true,missingDays:0,oldestSyncAt:new Date().toISOString()}, totals:{...count,spend:"100.000000",costPerDelivered:"14.285714"}, unknown:empty, unknownWithAdId:0, ads:[{...count,spend:"100.000000",costPerDelivered:"14.285714",adId:"123456",adsetId:"123457",campaignId:"123458",adName:"PRIVATE_SENTINEL",campaignName:"PRIVATE_SENTINEL",adsetName:"PRIVATE_SENTINEL",customerEmail:"PRIVATE_SENTINEL"}], choices:[], recommendations:[], collectedRevenue:null, customerPhone:"PRIVATE_SENTINEL" } as unknown as MediaReport;
function app(){let reads=0;const a=express();a.use('/api/integrations/ai-media-buyer',createAiMediaBuyerServiceRoutes({environment,readReport:async()=>{reads++;return structuredClone(fixture);}}));a.use(errorMiddleware);return {app:a,reads:()=>reads};}
const headers={Authorization:'Bearer '+token,'X-AI-Media-Buyer-Store-Id':storeId};
const endpoint='/api/integrations/ai-media-buyer/v1/report';
test('service projection minimizes the existing report and preserves null cash, coverage and ID strings',()=>{const output=projectMediaBuyerServiceReport(storeId,fixture);assert.equal(output.contract,'imad-media-buyer.v1');assert.equal(output.collectedRevenue,null);assert.equal(output.productCosts,null);assert.equal(output.totals.delivered,7);assert.equal(output.ads[0].campaignId,'123458');assert.ok(!JSON.stringify(output).includes('PRIVATE_SENTINEL'));assert.ok(!('recommendations' in output));});
test('unconfigured, expired, wrong installation and invalid service credentials fail closed',()=>{for(const env of [{},{...environment(),AI_MEDIA_BUYER_SERVICE_EXPIRES_AT:'2020-01-01'},{...environment(),STORE_INSTANCE_ID:'22222222-2222-4222-8222-222222222222'},{...environment(),AI_MEDIA_BUYER_SERVICE_EXPIRES_AT:new Date(Date.now()+91*86400000).toISOString()}])assert.throws(()=>authorizeMediaBuyerService({authorization:headers.Authorization,storeId},env));assert.throws(()=>authorizeMediaBuyerService({authorization:'Bearer '+token,storeId:'other-store'},environment()));assert.throws(()=>authorizeMediaBuyerService({authorization:'Bearer '+token+'wrong',storeId},environment()));assert.equal(authorizeMediaBuyerService({authorization:headers.Authorization,storeId},environment()),storeId);});
test('HTTP route accepts only scoped GET, rejects admin/cookie substitutes and never reads on failed authorization',async()=>{const a=app();await request(a.app).get(endpoint).query({from:'2026-11-01',to:'2026-11-30'}).expect(401);await request(a.app).get(endpoint).set('Cookie','admin=not-a-service-key').expect(401);await request(a.app).get(endpoint).set(headers).set('X-AI-Media-Buyer-Store-Id','other').expect(401);for(const method of ['post','put','delete','head'] as const)await request(a.app)[method](endpoint).set(headers).expect(405);assert.equal(a.reads(),0);const result=await request(a.app).get(endpoint).set(headers).query({from:'2026-11-01',to:'2026-11-30'}).expect(200);assert.equal(a.reads(),1);assert.match(result.headers['cache-control'],/no-store/);assert.equal(result.body.data.collectedRevenue,null);assert.ok(!JSON.stringify(result.body).includes('PRIVATE_SENTINEL'));});
test('unknown query keys cannot select a different store, operation or financial scope',async()=>{const a=app();await request(a.app).get(endpoint).set(headers).query({from:'2026-11-01',to:'2026-11-30',storeId:'other'}).expect(400);assert.equal(a.reads(),0);});

test('optional peer contract round-trip uses the real scoped HTTP router and the AI Media Buyer adapter', {skip: !process.env.AI_MEDIA_BUYER_WORKER_MODULE}, async()=>{
  const {pathToFileURL} = await import('node:url');
  const {resolve} = await import('node:path');
  const peer = await import(pathToFileURL(resolve(process.env.AI_MEDIA_BUYER_WORKER_MODULE!)).href);
  const a=app();
  const result=await peer.imadFetch({origin:'https://imadmode.com',storeId,token},{from:'2026-11-01',to:'2026-11-30'},async(url:URL,options:RequestInit)=>{
    assert.equal(options.method,'GET');assert.equal(options.redirect,'manual');
    const r=await request(a.app).get(url.pathname).query(Object.fromEntries(url.searchParams)).set(options.headers as Record<string,string>).expect(200);
    return new Response(JSON.stringify(r.body),{headers:{'content-type':'application/json'}});
  });
  assert.equal(a.reads(),1);assert.equal(result.totals.delivered,7);assert.equal(result.collectedRevenue,null);assert.ok(!JSON.stringify(result).includes('PRIVATE_SENTINEL'));
});
