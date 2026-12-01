import path from "node:path";
import { createHash } from "node:crypto";
import { access, lstat, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createConnection } from "node:net";
import sharp from "sharp";
import { AppError } from "../middleware/error.middleware";

export const CUTOUT_MODEL_SHA256 =
  "5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333";
const revision = "birefnet-lite-alpha-1";
const digest = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const execute = promisify(execFile);
export type CutoutRuntime = {
  python: string;
  model: string;
  cacheDirectory: string;
  workerSocket?: string;
};
export type CutoutState = {
  jobId: string;
  state: "processing" | "ready" | "failed";
  url?: string;
  error?: string;
};

export function uploadImageName(image: unknown): string {
  if (typeof image !== "string")
    throw new AppError("Ce produit ne possède pas de photo à détourer.", 400);
  // Only read content-addressed local uploads referenced by the product. Never fetch a URL.
  let pathname = image;
  try {
    if (image.startsWith("https://")) pathname = new URL(image).pathname;
  } catch {
    /* reject below */
  }
  const match = /^\/uploads\/([a-f0-9]{64}\.webp)$/.exec(pathname);
  if (!match)
    throw new AppError("Importez d’abord cette photo dans le catalogue pour la détourer.", 400);
  return match[1];
}

export async function readCutoutRuntime(): Promise<CutoutRuntime | null> {
  try {
    const file = process.env.IMAD_CUTOUT_CONFIG || "/etc/imadmode/cutout.json";
    const stat = await lstat(file);
    if (!stat.isFile() || stat.size > 4096) return null;
    const value = JSON.parse(await readFile(file, "utf8"));
    if (
      value.modelSha256 !== CUTOUT_MODEL_SHA256 ||
      ![value.python, value.model, value.cacheDirectory].every(
        (v) => typeof v === "string" && path.isAbsolute(v),
      )
    )
      return null;
    if (!(await lstat(value.model)).isFile()) return null;
    await access(value.python, constants.X_OK);
    if (value.workerSocket !== undefined) {
      if (
        typeof value.workerSocket !== "string" ||
        !path.isAbsolute(value.workerSocket) ||
        path.dirname(value.workerSocket) !== value.cacheDirectory ||
        !(await lstat(value.workerSocket)).isSocket()
      )
        return null;
    } else if (process.platform === "linux" && process.env.NODE_ENV === "production") {
      // A model must never inherit the web service's memory cgroup in production.
      return null;
    }
    return {
      python: value.python,
      model: value.model,
      cacheDirectory: value.cacheDirectory,
      ...(value.workerSocket ? { workerSocket: value.workerSocket } : {}),
    };
  } catch {
    return null;
  }
}

/** Private Unix IPC: no network endpoint, credentials or executable supplied by the caller. */
export async function requestCutoutWorker(
  socketPath: string,
  input: string,
  mask: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(socketPath);
    let response = "",
      settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      socket.destroy();
      if (error) reject(error);
      else resolve();
    };
    const deadline = setTimeout(() => finish(new Error("Cutout worker timeout")), 185_000);
    socket.once("connect", () => socket.write(JSON.stringify({ input, mask }) + "\n"));
    socket.on("error", (error) => finish(error));
    socket.on("end", () => {
      if (!settled) finish(new Error("Incomplete cutout response"));
    });
    socket.on("data", (bytes) => {
      response += bytes.toString("utf8");
      if (Buffer.byteLength(response) > 256) return finish(new Error("Invalid cutout response"));
      if (!response.includes("\n")) return;
      try {
        const result = JSON.parse(response.trim());
        if (result.version !== 1 || ![0, 1, 75, 76].includes(result.code))
          throw new Error("Invalid cutout response");
        if (result.code === 0) finish();
        else
          finish(Object.assign(new Error("Cutout worker rejected request"), { code: result.code }));
      } catch {
        finish(new Error("Invalid cutout response"));
      }
    });
  });
}

export async function runCutoutMask(runtime: CutoutRuntime, input: string, mask: string) {
  try {
    if (runtime.workerSocket) return await requestCutoutWorker(runtime.workerSocket, input, mask);
    if (process.platform === "linux" && process.env.NODE_ENV === "production")
      throw new Error("Dedicated cutout worker required");
    await execute(
      "/usr/bin/nice",
      [
        "-n",
        "10",
        runtime.python,
        path.resolve(__dirname, "../../../scripts/cutout-mask.py"),
        runtime.model,
        input,
        mask,
        path.join(runtime.cacheDirectory, "inference.lock"),
      ],
      {
        timeout: 180_000,
        killSignal: "SIGKILL",
        maxBuffer: 16 * 1024,
        env: {
          OMP_NUM_THREADS: "2",
          OPENBLAS_NUM_THREADS: "1",
          PYTHONNOUSERSITE: "1",
          LANG: "C.UTF-8",
        },
      },
    );
  } catch (error) {
    if ((error as { code?: number }).code === 75)
      throw new AppError(
        "Une autre photo est en cours de détourage. Réessayez dans un instant.",
        429,
      );
    if ((error as { code?: number }).code === 76)
      throw new AppError("Le serveur est occupé. Réessayez le détourage dans un instant.", 503);
    throw new AppError(
      "Le détourage n’a pas abouti. Réessayez ou importez une photo détourée.",
      422,
    );
  }
}

/** Apply only alpha, then save losslessly. The visible RGB pixels are never repainted. */
export async function applyCutoutMask(input: Buffer, mask: Buffer): Promise<Buffer> {
  const original = await sharp(input, { limitInputPixels: 20_000_000 })
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = original.info;
  if (Math.max(width, height) > 1600 || Math.min(width, height) < 16)
    throw new AppError(
      "Format de photo non pris en charge : importez une copie de 1600 pixels maximum.",
      422,
    );
  const alpha = await sharp(mask, { limitInputPixels: 3_000_000 })
    .removeAlpha()
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (alpha.info.width !== width || alpha.info.height !== height || alpha.info.channels !== 1)
    throw new AppError("Le détourage n’a pas produit un masque valide.", 422);
  let foreground = 0,
    background = 0,
    left = width,
    top = height,
    right = -1,
    bottom = -1;
  for (let i = 0; i < width * height; i++) {
    const value = Math.round((original.data[i * 4 + 3] * alpha.data[i]) / 255);
    original.data[i * 4 + 3] = value;
    if (value > 128) foreground++;
    if (value < 16) background++;
    if (value > 4) {
      const x = i % width,
        y = Math.floor(i / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (foreground < width * height * 0.015 || background < width * height * 0.02 || right < left)
    throw new AppError(
      "Les contours ne sont pas assez fiables. Utilisez une autre photo ou un détourage manuel.",
      422,
    );
  left = Math.max(0, left - 8);
  top = Math.max(0, top - 8);
  right = Math.min(width - 1, right + 8);
  bottom = Math.min(height - 1, bottom + 8);
  return sharp(original.data, { raw: { width, height, channels: 4 } })
    .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
    .webp({ lossless: true, effort: 4 })
    .toBuffer();
}

type Job = CutoutState & { updated: number };
export function createCutoutService(options: {
  uploadDirectory: string;
  runtime: () => Promise<CutoutRuntime | null>;
  runMask?: typeof runCutoutMask;
}) {
  const jobs = new Map<string, Job>();
  const key = (name: string) => digest(`${revision}:${CUTOUT_MODEL_SHA256}:${name}`);
  const worker = options.runMask || runCutoutMask;
  async function cached(runtime: CutoutRuntime, jobId: string): Promise<CutoutState | null> {
    try {
      const file = path.join(runtime.cacheDirectory, jobId + ".json"),
        stat = await lstat(file);
      if (!stat.isFile() || stat.size > 512) return null;
      const value = JSON.parse(await readFile(file, "utf8"));
      if (!/^\/uploads\/[a-f0-9]{64}\.webp$/.test(value.url)) return null;
      const result = path.join(options.uploadDirectory, value.url.slice(9)),
        info = await lstat(result);
      if (
        !info.isFile() ||
        info.size > 6 * 1024 * 1024 ||
        digest(await readFile(result)) !== path.basename(result, ".webp")
      )
        return null;
      return { jobId, state: "ready", url: value.url };
    } catch {
      return null;
    }
  }
  async function perform(runtime: CutoutRuntime, name: string, job: Job) {
    let folder: string | undefined;
    try {
      const source = path.join(options.uploadDirectory, name),
        stat = await lstat(source);
      if (!stat.isFile() || stat.size > 6 * 1024 * 1024)
        throw new AppError("Photo originale indisponible.", 422);
      const bytes = await readFile(source);
      if (digest(bytes) !== name.slice(0, -5))
        throw new AppError("La photo originale n’est pas valide.", 422);
      await mkdir(runtime.cacheDirectory, { recursive: true, mode: 0o700 });
      folder = await mkdtemp(path.join(runtime.cacheDirectory, "job-"));
      const input = path.join(folder, "input.png"),
        mask = path.join(folder, "mask.png");
      const image = sharp(bytes, { limitInputPixels: 20_000_000 }).rotate();
      const metadata = await image.metadata();
      if ((metadata.pages || 1) !== 1 || Math.max(metadata.width || 0, metadata.height || 0) > 1600)
        throw new AppError("Importez une photo de 1600 pixels maximum.", 422);
      await image.png().toFile(input);
      await worker(runtime, input, mask);
      if (!(await lstat(mask)).isFile() || (await lstat(mask)).size > 4 * 1024 * 1024)
        throw new Error("Mask too large");
      const output = await applyCutoutMask(await readFile(input), await readFile(mask));
      if (output.length > 5 * 1024 * 1024)
        throw new AppError("La photo détourée est trop volumineuse.", 422);
      const outputName = digest(output) + ".webp",
        url = "/uploads/" + outputName;
      await mkdir(options.uploadDirectory, { recursive: true });
      await writeFile(path.join(options.uploadDirectory, outputName), output, { flag: "wx" }).catch(
        async (e) => {
          if (e.code !== "EEXIST") throw e;
          if (
            digest(await readFile(path.join(options.uploadDirectory, outputName))) !==
            outputName.slice(0, -5)
          )
            throw new Error("Output checksum mismatch");
        },
      );
      const index = path.join(folder, "result.json");
      await writeFile(index, JSON.stringify({ url }), { mode: 0o600 });
      await rename(index, path.join(runtime.cacheDirectory, job.jobId + ".json"));
      Object.assign(job, { state: "ready", url, updated: Date.now() });
    } catch (error) {
      Object.assign(job, {
        state: "failed",
        error:
          error instanceof AppError
            ? error.message
            : "Détourage indisponible. Réessayez ou importez une photo détourée.",
        updated: Date.now(),
      });
      console.warn("Image cutout failed", {
        type: error instanceof AppError ? "processing" : "runtime",
      });
    } finally {
      if (folder) await rm(folder, { recursive: true, force: true }).catch(() => {});
    }
  }
  return {
    key,
    async status() {
      return {
        available: !!(await options.runtime()),
        local: true,
        engine: "BiRefNet Lite",
        busy: [...jobs.values()].some((j) => j.state === "processing"),
      };
    },
    async start(name: string): Promise<CutoutState> {
      if (!/^[a-f0-9]{64}\.webp$/.test(name)) throw new AppError("Photo invalide.", 400);
      const runtime = await options.runtime();
      if (!runtime) throw new AppError("Le service de détourage n’est pas disponible.", 503);
      const jobId = key(name),
        result = await cached(runtime, jobId);
      if (result) return result;
      const existing = jobs.get(jobId);
      if (existing?.state === "processing") return { jobId, state: "processing" };
      if ([...jobs.values()].some((j) => j.state === "processing"))
        throw new AppError(
          "Une autre photo est en cours de détourage. Réessayez dans un instant.",
          429,
        );
      for (const [id, job] of jobs)
        if (job.state !== "processing" && Date.now() - job.updated > 600_000) jobs.delete(id);
      if (jobs.size >= 32) jobs.delete(jobs.keys().next().value!);
      const job: Job = { jobId, state: "processing", updated: Date.now() };
      jobs.set(jobId, job);
      void perform(runtime, name, job);
      return { jobId, state: "processing" };
    },
    async read(jobId: string, sourceName: string): Promise<CutoutState> {
      if (!/^[a-f0-9]{64}$/.test(jobId) || key(sourceName) !== jobId)
        throw new AppError(
          "La photo du produit a changé. Rechargez le produit avant de recommencer.",
          409,
        );
      const runtime = await options.runtime();
      if (!runtime) throw new AppError("Le service de détourage n’est pas disponible.", 503);
      const result = await cached(runtime, jobId);
      if (result) return result;
      const job = jobs.get(jobId);
      if (!job) throw new AppError("Le traitement a été interrompu. Relancez le détourage.", 409);
      if (job.state === "ready")
        throw new AppError("La copie détourée est indisponible. Relancez le détourage.", 409);
      return {
        jobId,
        state: job.state,
        ...(job.url ? { url: job.url } : {}),
        ...(job.error ? { error: job.error } : {}),
      };
    },
  };
}
