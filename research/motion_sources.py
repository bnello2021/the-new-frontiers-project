"""Optional independent check of original data against all 370 R19 arrays.

The offline science replay is motion.py. This extra comparison uses Astropy
and lz4. It requires either public network access or a local byte store.
"""

import argparse
import hashlib
import io
import urllib.request
from pathlib import Path

import numpy as np
from astropy.io import fits
from astropy.wcs import WCS
from lz4 import block

from motion import ARRAYS, CASES


def retrieve(url, part):
    n = part["bytes"]
    headers = {
        "Accept-Encoding": "identity",
        "User-Agent": "NewFrontiersProject/1.13 (+https://newfrontiersproject.org/motion)",
    }
    if "start" in part:
        start = part["start"]
        headers["Range"] = f"bytes={start}-{start + n - 1}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=60) as res:
        if "start" in part and (
            res.status != 206
            or not res.headers.get("Content-Range", "").startswith(
                f"bytes {start}-{start + n - 1}/"
            )
        ):
            raise ValueError("Server did not return the exact slice")
        return res.read(n + 1)


def compare_rubin(prefix, data, center=None):
    with fits.open(io.BytesIO(data)) as h:
        hd = h[0].header
        if hd["BUNIT"] != "nJy" or h[1].header["UTYPE"] != "VarianceUncertainty":
            raise ValueError("Unexpected units")
        if center is not None:
            np.testing.assert_allclose(
                [hd["CRVAL1"], hd["CRVAL2"]], center, rtol=0, atol=1e-8
            )
        cd = np.array([[hd["PC1_1"], hd["PC1_2"]], [hd["PC2_1"], hd["PC2_2"]]]) * 3600
        return {
            prefix + "_" + key: value
            for key, value in dict(
                data=h[0].data,
                var=h[1].data,
                mask=h[2].data,
                psf=h[3].data,
                cd=cd,
                origin=[hd["CRPIX1"] - 1, hd["CRPIX2"] - 1],
            ).items()
        }


def compare_roman(row, pin, get):
    """Re-decode original ASDF lz4 blocks for only these data/context windows."""
    x, y, lo, hi = row["span"]
    stem = row["prefix"] + "_"
    raw = {}
    for name, kind, suffix in [("data", "<f4", "data"), ("context", "<u4", "mask")]:
        parts = row["ranges"][name]
        if [part["i"] for part in parts] != list(range(lo, hi + 1)):
            raise ValueError("Range gap")
        stream = b"".join(block.decompress(get(row["url"], part)) for part in parts)
        if len(stream) != 4194304 * len(parts):
            raise ValueError("Block length")
        indices = (
            (y + np.arange(-68, 69)[:, None]) * 5000
            + x
            + np.arange(-68, 69)[None, :]
            - lo * 1048576
        )
        raw[stem + suffix] = np.frombuffer(stream, dtype=kind)[indices]
    p = row["wcs"]
    if abs((p["orientation_ref"] + 180) % 360 - 180) > 1e-8:
        raise ValueError("Unexpected WCS rotation")
    w = WCS(naxis=2)
    w.wcs.ctype = ["RA---TAN", "DEC--TAN"]
    w.wcs.crpix = [p["x_ref"] + 1, p["y_ref"] + 1]
    w.wcs.crval = [p["ra_ref"], p["dec_ref"]]
    w.wcs.cdelt = [-p["pixel_scale_ref"], p["pixel_scale_ref"]]
    pix = w.all_world2pix([pin], 0)[0]
    np.testing.assert_allclose(pix, row["center"], atol=1e-5, rtol=0)
    raw[stem + "origin"] = np.array(row["center"]) - [x, y] + 68
    center, right, down = w.all_pix2world([[x, y], [x + 1, y], [x, y + 1]], 0)
    cd = np.stack([(right - center), (down - center)]) * [
        np.cos(np.deg2rad(pin[1])) * 3600,
        3600,
    ]
    raw[stem + "cd"] = cd.T
    return raw


def audit(reader):
    byte_count = 0

    def get(url, part):
        nonlocal byte_count
        data = reader(url, part)
        if (
            len(data) != part["bytes"]
            or hashlib.sha256(data).hexdigest() != part["sha256"]
        ):
            raise ValueError("Source response differs from the saved digest for " + url)
        byte_count += len(data)
        return data

    raw = {}
    for record, c in CASES.items():
        rows = [(record, c["fits"])] + [
            (r["id"], r["fits"])
            for r in c["controls"]["candidates"]
            if r["reason"] == "test"
        ]
        for key, triplet in rows:
            center = [c["alert"]["ra"], c["alert"]["dec"]] if key == record else None
            for name, stamp in triplet.items():
                raw.update(
                    compare_rubin(key + "-" + name, get(stamp["url"], stamp), center)
                )
        for row in c["roman"]:
            if "prefix" in row:
                raw.update(compare_roman(row, c["pin"], get))
    if raw.keys() != ARRAYS.keys():
        raise ValueError("Unexpected key set")
    for k, a in raw.items():
        if k.endswith("_cd"):
            np.testing.assert_allclose(a, ARRAYS[k], rtol=0, atol=1e-9)
        else:
            np.testing.assert_array_equal(a, ARRAYS[k])
    print(f"Checked {byte_count} source bytes against {len(raw)} arrays.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument(
        "--download",
        action="store_true",
        help="read about 95 MB of public stamps and exact compressed ranges, without caching",
    )
    group.add_argument(
        "--cache",
        type=Path,
        help="directory of existing raw blocks and FITS files, each named by its lowercase SHA-256",
    )
    args = parser.parse_args()
    if args.download:
        audit(retrieve)
    else:
        audit(lambda url, part: (args.cache / part["sha256"]).read_bytes())
