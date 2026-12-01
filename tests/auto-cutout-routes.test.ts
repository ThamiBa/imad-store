import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { defaultSiteContent } from "@imad-store/shared";
const { databaseUrl, createDatabase, dropDatabase } = require("../scripts/test-postgres.cjs");
const db = "imad_ci_" + randomBytes(8).toString("hex");
process.env.DATABASE_URL = databaseUrl(db);
process.env.IMAD_CUTOUT_CONFIG = "/nonexistent-isolated-cutout-config.json";
let p: any,
  app: any,
  owner: string,
  reader: string,
  content: string,
  product: string,
  snapshot: string;
const auth = (token: string) => ({ Authorization: "Bearer " + token });
async function commerce() {
  return JSON.stringify({
    products: await p.product.findMany(),
    stock: await p.productVariant.findMany(),
    orders: await p.order.findMany(),
    parcels: await p.olivraisonShipment.findMany(),
    sales: await p.posSale.findMany(),
  });
}
before(async () => {
  await createDatabase(db);
  ({ prisma: p } = await import("../backend/src/lib/prisma"));
  ({ app } = await import("../backend/src/app"));
  async function token(role: string, permissions: string[]) {
    const user = await p.user.create({
      data: {
        email: randomBytes(6).toString("hex") + "@example.invalid",
        passwordHash: "unused",
        firstName: "Fixture",
        lastName: "Cutout",
        role,
        permissions,
      },
    });
    return jwt.sign({ id: user.id, role, sv: user.authVersion }, process.env.JWT_SECRET!);
  }
  owner = await token("ADMIN", []);
  reader = await token("STAFF", ["orders.read"]);
  content = await token("STAFF", ["content.manage"]);
  const category = await p.category.create({
    data: { nameAr: "تجربة", nameFr: "Fixture", nameEn: "Fixture", slug: "cutout-test" },
  });
  const item = await p.product.create({
    data: {
      nameAr: "قطعة",
      nameFr: "Fixture",
      nameEn: "Fixture",
      descriptionFr: "Fixture",
      descriptionAr: "تجربة",
      descriptionEn: "Fixture",
      slug: "cutout-test-product",
      price: 150,
      categoryId: category.id,
      images: ["/uploads/" + "a".repeat(64) + ".webp"],
    },
  });
  product = item.id;
  await p.siteContent.create({
    data: { id: "site", draft: defaultSiteContent, published: defaultSiteContent },
  });
  snapshot = await commerce();
});
after(async () => {
  await p?.$disconnect();
  await dropDatabase(db);
});
test("Cutout routes require content permission and reveal no private runtime paths", async () => {
  await request(app).get("/api/uploads/cutout/config").expect(401);
  await request(app).post("/api/uploads/cutout").send({ productId: product }).expect(401);
  await request(app).get("/api/uploads/cutout/config").set(auth(reader)).expect(403);
  await request(app)
    .post("/api/uploads/cutout")
    .set(auth(reader))
    .send({ productId: product })
    .expect(403);
  for (const token of [owner, content]) {
    const value = await request(app).get("/api/uploads/cutout/config").set(auth(token)).expect(200);
    assert.equal(value.body.data.available, false);
    assert.equal(JSON.stringify(value.body).includes("/etc/"), false);
    await request(app)
      .post("/api/uploads/cutout")
      .set(auth(token))
      .send({ productId: product })
      .expect(503);
  }
  await request(app)
    .post("/api/uploads/cutout")
    .set(auth(owner))
    .send({ productId: product, url: "http://127.0.0.1/private" })
    .expect(400);
  await request(app)
    .post("/api/uploads/cutout")
    .set(auth(owner))
    .send({ productId: "invalid" })
    .expect(400);
  await request(app)
    .post("/api/uploads/cutout")
    .set(auth(owner))
    .send({ productId: "f".repeat(24) })
    .expect(404);
  assert.equal(await commerce(), snapshot);
});
test("Automatic cutout is a versioned draft preference and never publishes or changes the catalogue", async () => {
  const response = await request(app)
    .post("/api/content/draft")
    .set(auth(content))
    .send({ content: { ...defaultSiteContent, heroAutoCutout: true }, expectedRevision: 0 })
    .expect(200);
  const value = await request(app).get("/api/content/admin").set(auth(content)).expect(200);
  assert.equal(value.body.data.draft.heroAutoCutout, true);
  assert.equal(value.body.data.published.heroAutoCutout, undefined);
  await request(app)
    .post("/api/content/draft")
    .set(auth(content))
    .send({ content: { ...defaultSiteContent, heroAutoCutout: "yes" }, expectedRevision: 1 })
    .expect(400);
  assert.equal(await commerce(), snapshot);
  assert.equal(response.body.success, true);
});
