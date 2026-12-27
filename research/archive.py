"""Fetch only the Roman WFI coadd slices in sources.json. No network unless --download.
All offsets refer to the archived versions in this study. Refuse larger responses.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import struct
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from lz4 import block

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / 'sources.json').read_text(encoding='utf-8'))
SLABS = tuple(dict.fromkeys(k[:2] for k in SOURCES))
URL = "https://mast.stsci.edu/search/roman/api/v0.1/retrieve_product?"
K = 4194304
WIDTH = 5000

def retrieve(meta, start, count):
    stop = start + count - 1
    req = Request(URL + urlencode({"product_name":meta["name"]}), headers={
        "Range": f"bytes={start}-{stop}", "Accept-Encoding": "identity",
        "User-Agent":"TheNewFrontiersProject/1 (public research, reproducibility)"})
    with urlopen(req, timeout=110) as response:
        expected = f"bytes {start}-{stop}/{meta['size']}"
        if response.status != 206 or response.headers.get("Content-Range") != expected:
            raise ValueError("Archive revision changed or server refused a partial response")
        data = response.read(count)
        if len(data) != count:
            raise OSError("Incomplete range")
        return data

def portion(folder, label, download=False):
    info = SOURCES[label]
    file = folder / (label + ".strip")
    count = info["bytesRequested"]
    if not file.exists():
        if not download:
            raise FileNotFoundError(file)
        partial = file.with_suffix('.pending')
        left = partial.stat().st_size if partial.exists() else 0
        while left < count:
            step = min(count-left, 12_632_340)
            for i in range(3):
                try:
                    body = retrieve(info, info["position"]+left, step)
                    break
                except (OSError, TimeoutError):
                    if i == 2:
                        raise
                    time.sleep(2**i)
            with partial.open('ab') as f:
                f.write(body)
            left += len(body)
        partial.rename(file)
    raw = file.read_bytes()
    if len(raw) != count:
        raise ValueError("Stored bytes do not match the requested length")
    digest = hashlib.sha256(raw).hexdigest()
    if info.get('sha256') and digest != info['sha256']:
        raise ValueError("Source revision mismatch")
    return raw, digest

def unpack(raw, meta):
    # The first ASDF block is the 5000 x 5000, IEEE little-endian float32 science array.
    parts = []
    ptr = 0
    for _ in range(meta['chunks']):
        length = int.from_bytes(raw[ptr:ptr+4],'big')
        if not 0 < length <= 4210780 or int.from_bytes(raw[ptr+4:ptr+8],'little') != K:
            raise ValueError('Unexpected lz4 encoding')
        chunk = block.decompress(raw[ptr+4:ptr+4+length])
        if len(chunk) != K:
            raise ValueError("Bad chunk")
        parts.append(chunk)
        ptr += 4+length
    offset = meta['start'] * K // 4
    first = (offset + WIDTH - 1) // WIDTH
    last = (offset + meta['chunks'] * K // 4) // WIDTH
    body = b''.join(parts)
    matrix = np.frombuffer(body, dtype='<f4', count=(last-first)*WIDTH, offset=4*(first*WIDTH-offset))
    return first, matrix.reshape(last-first, WIDTH)

def read_strip(folder, label):
    return unpack(portion(folder, label)[0], SOURCES[label])

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("folder", type=Path)
    p.add_argument("--download",action="store_true",help="Fetch missing ranges from MAST, up to 455 MB")
    args = p.parse_args()
    if args.download:
        args.folder.mkdir(exist_ok=True, parents=True)
    def process(key):
        raw, digest = portion(args.folder, key, args.download)
        y, m = unpack(raw,SOURCES[key])
        print(key, y, len(m), digest, flush=True)
    with ThreadPoolExecutor(max_workers=2) as workers:
        list(workers.map(process,SOURCES))
if __name__ == '__main__':
    main()

