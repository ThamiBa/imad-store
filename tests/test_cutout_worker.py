import importlib.util
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts/cutout-worker.py"
spec = importlib.util.spec_from_file_location("cutout_worker", SCRIPT)
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


class PrivateWorkerTest(unittest.TestCase):
    def test_paths_cannot_escape_a_private_job_or_replace_an_output(self):
        with tempfile.TemporaryDirectory(prefix="imad-cw-", dir="/tmp") as directory:
            cache = Path(directory)
            folder = cache / "job-123456"
            folder.mkdir()
            source = folder / "input.png"
            target = folder / "mask.png"
            source.write_bytes(b"isolated fixture")
            value = {"input": str(source), "mask": str(target)}
            self.assertEqual(worker.validate_request(value, cache), (source, target))
            for invalid in [
                {**value, "command": "unexpected"},
                {**value, "mask": str(cache / "outside.png")},
                {**value, "input": str(cache / "outside.png")},
                {"input": 1, "mask": str(target)},
            ]:
                with self.assertRaises(ValueError):
                    worker.validate_request(invalid, cache)
            target.write_bytes(b"keep")
            with self.assertRaises(ValueError):
                worker.validate_request(value, cache)
            self.assertEqual(target.read_bytes(), b"keep")
            target.unlink()
            source.unlink()
            outside = cache / "original.png"
            outside.write_bytes(b"keep original")
            source.symlink_to(outside)
            with self.assertRaises(ValueError):
                worker.validate_request(value, cache)
            self.assertEqual(outside.read_bytes(), b"keep original")

    def test_real_unix_request_runs_only_the_installed_masker_and_cleans_its_socket(self):
        with tempfile.TemporaryDirectory(prefix="imad-cw-", dir="/tmp") as directory:
            cache = Path(directory)
            cache.chmod(0o700)
            endpoint = cache / "worker.sock"
            fake = cache / "fake-mask.py"
            fake.write_text("import pathlib,sys\npathlib.Path(sys.argv[3]).write_bytes(b'fixture mask')\n")
            model = cache / "fixture-model"
            model.write_bytes(b"not a real model")
            config = cache / "config.json"
            config.write_text(json.dumps({"cacheDirectory": str(cache), "workerSocket": str(endpoint),
                                          "maskScript": str(fake), "model": str(model)}))
            process = subprocess.Popen([sys.executable, str(SCRIPT), "--config", str(config)],
                                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            try:
                for _ in range(100):
                    if endpoint.exists() or process.poll() is not None:
                        break
                    time.sleep(0.02)
                self.assertIsNone(process.poll())
                self.assertTrue(endpoint.is_socket())
                self.assertEqual(endpoint.stat().st_mode & 0o777, 0o600)
                folder = cache / "job-abcdef"
                folder.mkdir()
                source, target = folder / "input.png", folder / "mask.png"
                source.write_bytes(b"fixture original")
                def request(value):
                    with socket.socket(socket.AF_UNIX) as connection:
                        connection.settimeout(5)
                        connection.connect(str(endpoint))
                        connection.sendall(json.dumps(value).encode() + b"\n")
                        return json.loads(connection.makefile("rb").readline())
                value = {"input": str(source), "mask": str(target)}
                self.assertEqual(request(value), {"version": 1, "code": 0})
                self.assertEqual(target.read_bytes(), b"fixture mask")
                self.assertEqual(source.read_bytes(), b"fixture original")
                self.assertEqual(request(value)["code"], 1)
                self.assertEqual(request({**value, "command": "not allowed"})["code"], 1)
                self.assertEqual(request({**value, "mask": "/tmp/not-allowed-mask.png"})["code"], 1)
            finally:
                process.terminate()
                process.communicate(timeout=5)
            self.assertFalse(endpoint.exists())


if __name__ == "__main__":
    unittest.main()
