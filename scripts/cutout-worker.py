#!/usr/bin/env python3
"""Run alpha-mask jobs in a dedicated memory cgroup, outside the web service."""
import argparse
import fcntl
import json
import os
from pathlib import Path
import re
import signal
import socketserver
import stat
import subprocess
import sys
import threading


def validate_request(value, cache):
    if not isinstance(value, dict) or set(value) != {"input", "mask"}:
        raise ValueError("Invalid request")
    if not all(isinstance(value[k], str) for k in value):
        raise ValueError("Invalid paths")
    source, target = Path(value["input"]), Path(value["mask"])
    folder = source.parent
    if (not source.is_absolute() or source.name != "input.png" or target != folder / "mask.png"
            or folder.parent != cache or not re.fullmatch(r"job-[A-Za-z0-9_-]{6,40}", folder.name)
            or folder.is_symlink() or not folder.is_dir() or folder.resolve().parent != cache.resolve()):
        raise ValueError("Paths must belong to a private cutout job")
    info = source.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_size > 20 * 1024 * 1024:
        raise ValueError("Invalid source")
    if target.exists() or target.is_symlink():
        raise ValueError("Output already exists")
    return source, target


class Worker(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True
    block_on_close = False

    def __init__(self, config):
        self.config = config
        self.busy = threading.Lock()
        super().__init__(config["workerSocket"], Request)
        os.chmod(config["workerSocket"], 0o600)


class Request(socketserver.StreamRequestHandler):
    def handle(self):
        self.connection.settimeout(5)
        acquired = False
        code = 1
        try:
            line = self.rfile.readline(4097)
            if len(line) > 4096 or not line.endswith(b"\n"):
                raise ValueError("Invalid request")
            config = self.server.config
            source, target = validate_request(json.loads(line), Path(config["cacheDirectory"]))
            acquired = self.server.busy.acquire(blocking=False)
            if not acquired:
                code = 75
            else:
                # Arguments are fixed by the installation; clients supply only two validated job paths.
                result = subprocess.run(
                    [sys.executable, config["maskScript"], config["model"], str(source), str(target),
                     str(Path(config["cacheDirectory"]) / "inference.lock")],
                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                    timeout=180, env={"OMP_NUM_THREADS": "2", "OPENBLAS_NUM_THREADS": "1",
                                      "PYTHONNOUSERSITE": "1", "LANG": "C.UTF-8"},
                )
                code = result.returncode if result.returncode in (0, 75, 76) else 1
        except Exception:
            code = 1
        finally:
            if acquired:
                self.server.busy.release()
        try:
            self.wfile.write(json.dumps({"version": 1, "code": code}).encode() + b"\n")
        except OSError:
            pass


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True, type=Path)
    args = parser.parse_args()
    config = json.loads(args.config.read_text())
    for key in ("cacheDirectory", "workerSocket", "model", "maskScript"):
        if not isinstance(config.get(key), str) or not Path(config[key]).is_absolute():
            raise ValueError("Absolute installed paths required")
    cache = Path(config["cacheDirectory"])
    endpoint = Path(config["workerSocket"])
    if endpoint.parent != cache or cache.is_symlink() or not cache.is_dir():
        raise ValueError("Private cache directory required")
    info = cache.stat()
    if info.st_uid != os.getuid() or stat.S_IMODE(info.st_mode) & 0o077:
        raise ValueError("Cache must be owned by the service user and private")
    with (cache / "worker.lock").open("a") as lease:
        fcntl.flock(lease, fcntl.LOCK_EX | fcntl.LOCK_NB)
        if endpoint.exists() or endpoint.is_symlink():
            if not stat.S_ISSOCK(endpoint.lstat().st_mode):
                raise ValueError("Refusing to replace a non-socket file")
            endpoint.unlink()
        def stop(_signal, _frame):
            raise SystemExit(0)
        signal.signal(signal.SIGTERM, stop)
        try:
            with Worker(config) as server:
                print("CUTOUT PRIVATE WORKER READY", flush=True)
                server.serve_forever(poll_interval=0.5)
        finally:
            if endpoint.exists() and stat.S_ISSOCK(endpoint.lstat().st_mode):
                endpoint.unlink()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("Cutout private worker unavailable", file=sys.stderr)
        sys.exit(1)
