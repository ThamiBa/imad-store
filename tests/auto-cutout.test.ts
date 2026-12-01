import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink, readdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { createServer } from "node:net";
import {
  applyCutoutMask,
  createCutoutService,
  uploadImageName,
  runCutoutMask,
} from "../backend/src/lib/image-cutout";
import { cleanCutoutAlpha } from "../backend/src/lib/cutout-framing";

const sha = (value: Buffer) => createHash("sha256").update(value).digest("hex");
async function fixture() {
  const root = await mkdtemp(path.join(os.tmpdir(), "imad-cutout-test-")),
    uploads = path.join(root, "uploads"),
    cache = path.join(root, "private");
  await mkdir(uploads);
  const width = 64,
    height = 80,
    pixels = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = i % 251;
    pixels[i * 4 + 1] = (i * 7) % 251;
    pixels[i * 4 + 2] = (i * 13) % 251;
    pixels[i * 4 + 3] = 255;
  }
  const original = await sharp(pixels, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true })
    .toBuffer();
  const source = sha(original) + ".webp";
  await writeFile(path.join(uploads, source), original);
  const maskPixels = Buffer.alloc(width * height);
  for (let y = 16; y < 64; y++)
    for (let x = 16; x < 48; x++) maskPixels[y * width + x] = x === 16 ? 128 : 255;
  const mask = await sharp(maskPixels, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
  return {
    root,
    uploads,
    cache,
    original,
    source,
    mask,
    pixels,
    runtime: { python: process.execPath, model: "isolated-fake-model", cacheDirectory: cache },
    dispose: () => rm(root, { recursive: true, force: true }),
  };
}
async function complete(
  service: ReturnType<typeof createCutoutService>,
  id: string,
  source: string,
) {
  for (let i = 0; i < 200; i++) {
    const value = await service.read(id, source);
    if (value.state !== "processing") return value;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error("Isolated job did not complete");
}

test("Cutout accepts only content-addressed uploads and never fetches a remote URL", () => {
  const name = "a".repeat(64) + ".webp";
  assert.equal(uploadImageName("/uploads/" + name), name);
  assert.equal(uploadImageName("https://imadmode.com/uploads/" + name), name);
  for (const value of [
    "https://example.invalid/photo.jpg",
    "/uploads/../private",
    "/uploads/" + name + "?x=1",
    "file:///etc/passwd",
    "data:image/png;base64,x",
    null,
  ])
    assert.throws(() => uploadImageName(value));
});
test("Alpha-only processing keeps every visible original RGB pixel and produces transparency", async () => {
  const f = await fixture();
  try {
    const result = await applyCutoutMask(f.original, f.mask);
    const decoded = await sharp(result).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(decoded.info.width, 48);
    assert.equal(decoded.info.height, 64);
    let transparent = 0,
      opaque = 0;
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 48; x++) {
        const i = (y * 48 + x) * 4;
        if (!decoded.data[i + 3]) {
          transparent++;
          continue;
        }
        opaque++;
        const original = ((y + 8) * 64 + x + 8) * 4;
        assert.deepEqual(
          decoded.data.subarray(i, i + 3),
          f.pixels.subarray(original, original + 3),
        );
      }
    assert.ok(transparent > 100);
    assert.ok(opaque > 100);
    assert.equal(sha(await readFile(path.join(f.uploads, f.source))), sha(f.original));
    for (const value of [0, 255]) {
      const flat = await sharp(Buffer.alloc(64 * 80, value), {
        raw: { width: 64, height: 80, channels: 1 },
      })
        .png()
        .toBuffer();
      await assert.rejects(applyCutoutMask(f.original, flat));
    }
  } finally {
    await f.dispose();
  }
});
test("Identical requests share one job; a restart reuses the persisted result without rewriting originals", async () => {
  const f = await fixture();
  let calls = 0,
    release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const service = createCutoutService({
    uploadDirectory: f.uploads,
    runtime: async () => f.runtime,
    runMask: async (_runtime, _input, output) => {
      calls++;
      await gate;
      await writeFile(output, f.mask);
    },
  });
  try {
    const [first, second] = await Promise.all([service.start(f.source), service.start(f.source)]);
    assert.equal(first.jobId, second.jobId);
    assert.equal(first.state, "processing");
    await assert.rejects(service.start("b".repeat(64) + ".webp"), { status: 429 });
    release();
    const result = await complete(service, first.jobId, f.source);
    assert.equal(result.state, "ready");
    assert.equal(calls, 1);
    assert.match(result.url!, /^\/uploads\/[a-f0-9]{64}\.webp$/);
    await assert.rejects(service.read(first.jobId, "b".repeat(64) + ".webp"), { status: 409 });
    const restarted = createCutoutService({
      uploadDirectory: f.uploads,
      runtime: async () => f.runtime,
      runMask: async () => {
        throw Error("Must not execute");
      },
    });
    assert.deepEqual(await restarted.start(f.source), result);
    assert.equal((await readdir(f.uploads)).length, 2);
    assert.equal(sha(await readFile(path.join(f.uploads, f.source))), sha(f.original));
    assert.equal(
      (await readdir(f.cache)).some((name) => name.startsWith("job-")),
      false,
    );
  } finally {
    release();
    await f.dispose();
  }
});
test("Unavailable configuration, missing results, corrupt originals and symbolic links fail safely", async () => {
  const f = await fixture();
  try {
    const off = createCutoutService({ uploadDirectory: f.uploads, runtime: async () => null });
    assert.equal((await off.status()).available, false);
    await assert.rejects(off.start(f.source), { status: 503 });
    const service = createCutoutService({
      uploadDirectory: f.uploads,
      runtime: async () => f.runtime,
      runMask: async () => {
        throw Error("Should not read unsafe source");
      },
    });
    await assert.rejects(service.read(service.key(f.source), f.source), { status: 409 });
    const corrupt = "b".repeat(64) + ".webp";
    await writeFile(path.join(f.uploads, corrupt), f.original);
    const first = await service.start(corrupt);
    assert.equal((await complete(service, first.jobId, corrupt)).state, "failed");
    const linked = "c".repeat(64) + ".webp";
    await symlink(path.join(f.uploads, f.source), path.join(f.uploads, linked));
    const second = await service.start(linked);
    assert.equal((await complete(service, second.jobId, linked)).state, "failed");
    assert.equal(sha(await readFile(path.join(f.uploads, f.source))), sha(f.original));
  } finally {
    await f.dispose();
  }
});

test("Dedicated worker IPC never launches the web process Python and handles busy or invalid responses", async () => {
  const root = await mkdtemp("/tmp/imad-ipc-");
  const endpoint = path.join(root, "worker.sock");
  let reply = JSON.stringify({ version: 1, code: 0 }) + "\n";
  const requests: unknown[] = [];
  const server = createServer((socket) => {
    let body = "";
    socket.on("data", (chunk) => {
      body += chunk.toString();
      if (!body.endsWith("\n")) return;
      requests.push(JSON.parse(body));
      socket.end(reply);
    });
  });
  await new Promise<void>((resolve) => server.listen(endpoint, resolve));
  const runtime = {
    python: "/nonexistent-python-must-not-run",
    model: "/unused-model",
    cacheDirectory: root,
    workerSocket: endpoint,
  };
  try {
    await runCutoutMask(runtime, "/private/job-123456/input.png", "/private/job-123456/mask.png");
    assert.deepEqual(requests[0], {
      input: "/private/job-123456/input.png",
      mask: "/private/job-123456/mask.png",
    });
    for (const [code, status] of [
      [75, 429],
      [76, 503],
      [1, 422],
    ]) {
      reply = JSON.stringify({ version: 1, code }) + "\n";
      await assert.rejects(
        runCutoutMask(runtime, "/input", "/mask"),
        (error: any) => error.status === status,
      );
    }
    for (const invalid of [
      "{}\n",
      '{"version":1,"code":"0"}\n',
      "x".repeat(300) + "\n",
      '{"version":1,"code":0}',
    ]) {
      reply = invalid;
      await assert.rejects(
        runCutoutMask(runtime, "/input", "/mask"),
        (error: any) => error.status === 422,
      );
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});

test("Faint logo, opaque detached logo and soft bridges cannot lower the visible subject", async () => {
  const width = 160,
    height = 320;
  const pixels = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = i % 251;
    pixels[i * 4 + 1] = (i * 7) % 251;
    pixels[i * 4 + 2] = (i * 13) % 251;
    pixels[i * 4 + 3] = 255;
  }
  const original = await sharp(pixels, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  const subject = Buffer.alloc(width * height);
  for (let y = 90; y < 295; y++)
    for (let x = 50; x < 110; x++) subject[y * width + x] = x === 50 ? 128 : 255;
  const run = async (mask: Buffer) =>
    applyCutoutMask(
      original,
      await sharp(mask, { raw: { width, height, channels: 1 } })
        .png()
        .toBuffer(),
    );
  const expected = await run(subject);
  for (const opacity of [5, 54, 255]) {
    const dirty = Buffer.from(subject);
    for (let y = 8; y < 30; y++) for (let x = 66; x < 94; x++) dirty[y * width + x] = opacity;
    const actual = await run(dirty);
    assert.deepEqual(actual, expected, `detached logo opacity ${opacity}`);
  }
  const bridge = Buffer.from(subject);
  for (let y = 10; y < 90; y++) bridge[y * width + 80] = 54;
  for (let y = 8; y < 30; y++) for (let x = 66; x < 94; x++) bridge[y * width + x] = 255;
  const result = await sharp(await run(bridge))
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(result.info.height, 221, "weak connected pixels do not add headroom");
  assert.equal(result.info.width, 76);
});

test("Detached shoes and soft subject edges survive; distant comparable subjects require review", () => {
  const width = 160,
    height = 320,
    pixels = Buffer.alloc(width * height * 4);
  const rectangle = (left: number, top: number, right: number, bottom: number, alpha: number) => {
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) pixels[(y * width + x) * 4 + 3] = alpha;
  };
  rectangle(50, 40, 110, 270, 255);
  rectangle(55, 275, 75, 285, 255);
  rectangle(49, 40, 50, 270, 128);
  rectangle(48, 40, 49, 270, 6);
  const bounds = cleanCutoutAlpha(pixels, width, height);
  assert.equal(bounds.top, 32);
  assert.equal(bounds.top + bounds.height, 292 + 1);
  assert.equal(pixels[(280 * width + 60) * 4 + 3], 255, "detached shoe kept");
  assert.equal(pixels[(100 * width + 48) * 4 + 3], 6, "soft fringe kept");
  rectangle(0, 0, 40, 100, 255);
  assert.throws(() => cleanCutoutAlpha(pixels, width, height), /Ambiguous/);
});

test("Changing cleanup version never serves an obsolete cached cutout", async () => {
  const f = await fixture();
  try {
    await mkdir(f.cache);
    const legacyKey = sha(
      Buffer.from(
        `birefnet-lite-alpha-1:5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333:${f.source}`,
      ),
    );
    await writeFile(
      path.join(f.cache, legacyKey + ".json"),
      JSON.stringify({ url: "/uploads/" + f.source }),
    );
    let calls = 0;
    const service = createCutoutService({
      uploadDirectory: f.uploads,
      runtime: async () => f.runtime,
      runMask: async (_runtime, _input, output) => {
        calls++;
        await writeFile(output, f.mask);
      },
    });
    const job = await service.start(f.source);
    assert.notEqual(job.jobId, legacyKey);
    assert.equal((await complete(service, job.jobId, f.source)).state, "ready");
    assert.equal(calls, 1);
  } finally {
    await f.dispose();
  }
});
