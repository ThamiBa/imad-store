#!/usr/bin/env python3
"""Install the optional CPU-only image masker; never open a store database."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import urllib.request
import shutil

MODEL_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx"
MODEL_SHA256 = "5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333"


def main():
    os.umask(0o022)
    parser = argparse.ArgumentParser()
    parser.add_argument("--prefix", required=True, type=Path)
    parser.add_argument("--config", type=Path)
    parser.add_argument("--cache", type=Path)
    parser.add_argument("--user")
    parser.add_argument("--worker-socket", type=Path)
    args = parser.parse_args()
    if not args.prefix.is_absolute() or (args.config and not args.cache) or (args.worker_socket and not args.config):
        parser.error("Use an absolute prefix and provide a cache directory with config")
    args.prefix.mkdir(parents=True, exist_ok=True)
    python = args.prefix / "venv/bin/python3"
    if not python.exists() or subprocess.run([str(python), "-m", "pip", "--version"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode != 0:
        subprocess.run([sys.executable, "-m", "venv", str(args.prefix / "venv")], check=True)
    requirements = Path(__file__).with_name("cutout-requirements.txt")
    subprocess.run([str(python), "-m", "pip", "--isolated", "install", "--index-url", "https://pypi.org/simple", "--disable-pip-version-check", "--only-binary=:all:", "-r", str(requirements)], check=True)
    model = args.prefix / "birefnet-lite.onnx"
    if not model.exists():
        download = args.prefix / "model.download"
        try:
            urllib.request.urlretrieve(MODEL_URL, download)
            if hashlib.sha256(download.read_bytes()).hexdigest() != MODEL_SHA256:
                raise RuntimeError("Model checksum mismatch")
            download.replace(model)
        finally:
            download.unlink(missing_ok=True)
    if hashlib.sha256(model.read_bytes()).hexdigest() != MODEL_SHA256:
        raise RuntimeError("Model checksum mismatch")
    subprocess.run([str(python), "-c", "import onnxruntime,numpy,PIL;print('CPU runtime imports verified')"], check=True)
    if args.config:
        import pwd
        if not args.cache.is_absolute() or not args.config.is_absolute() or not args.user:
            parser.error("Config requires absolute paths and an application user")
        identity = pwd.getpwnam(args.user)
        args.cache.mkdir(parents=True, exist_ok=True, mode=0o700)
        os.chown(args.cache, identity.pw_uid, identity.pw_gid)
        os.chmod(args.cache, 0o700)
        value = {"python": str(python), "model": str(model), "modelSha256": MODEL_SHA256, "cacheDirectory": str(args.cache)}
        if args.worker_socket:
            if not args.worker_socket.is_absolute() or args.worker_socket.parent != args.cache:
                parser.error("Worker socket must be inside the private cache")
            for name in ("cutout-mask.py", "cutout-worker.py"):
                shutil.copyfile(Path(__file__).with_name(name), args.prefix / name)
                os.chmod(args.prefix / name, 0o644)
            value.update(workerSocket=str(args.worker_socket), maskScript=str(args.prefix / "cutout-mask.py"))
        args.config.parent.mkdir(parents=True, exist_ok=True)
        if args.config.exists() and json.loads(args.config.read_text()) != value:
            raise RuntimeError("Existing cutout configuration differs; no overwrite")
        if not args.config.exists():
            with os.fdopen(os.open(args.config, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as handle:
                handle.write(json.dumps(value, indent=2))
            os.chown(args.config, 0, identity.pw_gid)
            os.chmod(args.config, 0o640)
    print("CUTOUT CPU RUNTIME VERIFIED", flush=True)


if __name__ == "__main__":
    main()
