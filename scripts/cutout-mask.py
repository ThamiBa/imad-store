#!/usr/bin/env python3
"""Produce an alpha mask only. Never generate or repaint product pixels.

BiRefNet Lite preprocessing follows the upstream model/rembg documentation.
See docs/AUTO_CUTOUT.md for model provenance and third-party notices.
"""
import hashlib
import os
import sys

MODEL_SHA256 = "5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333"


def main():
    import fcntl
    from pathlib import Path

    if len(sys.argv) != 5:
        raise ValueError("Expected model, input, mask, and lock paths")
    model, source, target, lock = map(Path, sys.argv[1:])
    if sys.platform.startswith("linux"):
        available = next(
            (int(line.split()[1]) for line in Path("/proc/meminfo").read_text().splitlines()
             if line.startswith("MemAvailable:")), 0
        )
        if available < 8 * 1024 * 1024:
            return 76
    if hashlib.sha256(model.read_bytes()).hexdigest() != MODEL_SHA256:
        raise ValueError("Model checksum mismatch")
    with lock.open("a") as lease:
        try:
            fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 75
        import numpy as np
        import onnxruntime as ort
        from PIL import Image

        ort.disable_telemetry_events()
        Image.MAX_IMAGE_PIXELS = 20_000_000
        with Image.open(source) as image:
            size = image.size
            if max(size) > 1600 or min(size) < 16:
                raise ValueError("Unsupported image dimensions")
            rgb = image.convert("RGB").resize((1024, 1024), Image.Resampling.LANCZOS)
        pixels = np.asarray(rgb, dtype=np.float32) / 255.0
        pixels = (pixels - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array(
            [0.229, 0.224, 0.225], dtype=np.float32
        )
        tensor = pixels.transpose(2, 0, 1)[None, ...]
        options = ort.SessionOptions()
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        options.log_severity_level = 3
        session = ort.InferenceSession(str(model), sess_options=options, providers=["CPUExecutionProvider"])
        logits = session.run(None, {session.get_inputs()[0].name: tensor})[0][0, 0]
        prediction = 1.0 / (1.0 + np.exp(-np.clip(logits, -60, 60)))
        if not np.isfinite(prediction).all() or float(prediction.max() - prediction.min()) < 0.01:
            raise ValueError("Unusable mask")
        # The upstream Lite export uses the same min/max calibration as rembg.
        prediction = (prediction - prediction.min()) / (prediction.max() - prediction.min())
        mask = Image.fromarray(np.clip(prediction * 255, 0, 255).astype("uint8"))
        mask.resize(size, Image.Resampling.LANCZOS).save(target, format="PNG")
    return 0


if __name__ == "__main__":
    os.umask(0o077)
    try:
        sys.exit(main())
    except Exception:
        print("Background mask processing failed", file=sys.stderr)
        sys.exit(1)
