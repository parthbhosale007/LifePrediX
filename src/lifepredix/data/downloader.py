"""Downloader for Backblaze Drive Stats quarterly archives."""

import os
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import List, Optional

import requests

BASE_URL = "https://f001.backblazeb2.com/file/Backblaze-Hard-Drive-Data"

# 6 quarters:
# Train: 2024-Q4, 2025-Q1, 2025-Q2
# Validation: 2025-Q3, 2025-Q4
# Out-of-time Test: 2026-Q1
DEFAULT_QUARTERS: List[str] = [
    "data_Q1_2026.zip",
    "data_Q4_2025.zip",
    "data_Q3_2025.zip",
    "data_Q2_2025.zip",
    "data_Q1_2025.zip",
    "data_Q4_2024.zip",
]


def download_quarter(
    filename: str,
    dest_dir: Path,
    chunk_size: int = 1024 * 1024,
) -> Path:
    """Download a single quarterly zip file with resume support and progress reporting."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    out_path = dest_dir / filename
    url = f"{BASE_URL}/{filename}"

    # Get remote size
    try:
        head_resp = requests.head(url, timeout=15)
        remote_size = int(head_resp.headers.get("Content-Length", 0))
    except Exception as e:
        print(f"[!] Could not get remote size for {filename}: {e}", flush=True)
        remote_size = 0

    local_size = out_path.stat().st_size if out_path.exists() else 0
    if remote_size > 0 and local_size == remote_size:
        print(f"[OK] {filename} already exists ({local_size / (1024*1024):.1f} MB), skipping download.", flush=True)
        return out_path

    # Try curl first if available (fastest on Windows)
    curl_path = shutil.which("curl.exe") or shutil.which("curl")
    if curl_path:
        print(f"[*] Downloading {filename} via curl...", flush=True)
        cmd = [curl_path, "-L", "-C", "-", "-o", str(out_path), url]
        res = subprocess.run(cmd)
        if res.returncode == 0 and out_path.exists() and (remote_size == 0 or out_path.stat().st_size == remote_size):
            print(f"[OK] Downloaded {filename} ({out_path.stat().st_size / (1024*1024):.1f} MB)", flush=True)
            return out_path

    # Fallback to requests streaming
    headers = {}
    mode = "wb"
    if local_size > 0 and local_size < remote_size:
        headers["Range"] = f"bytes={local_size}-"
        mode = "ab"
        print(f"[*] Resuming {filename} from {local_size / (1024*1024):.1f} MB...", flush=True)
    else:
        local_size = 0
        print(f"[*] Downloading {filename}...", flush=True)

    t0 = time.time()
    last_p = t0
    with requests.get(url, stream=True, headers=headers, timeout=30) as r:
        r.raise_for_status()
        with open(out_path, mode) as f:
            for chunk in r.iter_content(chunk_size=chunk_size):
                if chunk:
                    f.write(chunk)
                    local_size += len(chunk)
                    now = time.time()
                    if now - last_p >= 5:
                        speed = local_size / (now - t0) / (1024 * 1024)
                        pct = (local_size / remote_size * 100) if remote_size > 0 else 0
                        print(f"    {local_size / (1024*1024):.1f} MB ({pct:.1f}%) @ {speed:.2f} MB/s", flush=True)
                        last_p = now

    print(f"[OK] Completed {filename} ({local_size / (1024*1024):.1f} MB)", flush=True)
    return out_path


def download_all(
    dest_dir: Optional[Path] = None,
    quarters: Optional[List[str]] = None,
) -> List[Path]:
    """Download multiple quarterly archives."""
    if dest_dir is None:
        dest_dir = Path("data/raw")
    if quarters is None:
        quarters = DEFAULT_QUARTERS

    downloaded = []
    for q in quarters:
        p = download_quarter(q, dest_dir)
        downloaded.append(p)
    return downloaded


if __name__ == "__main__":
    quarters_to_get = sys.argv[1:] if len(sys.argv) > 1 else DEFAULT_QUARTERS
    download_all(quarters=quarters_to_get)
