"""Rebuild the Roman F158 cross-reference from three named public TAP results.

Supply the unmodified CAOM replies in the order in the published source list.
Input can be gzipped. This runs locally without making requests.
"""
import argparse
import gzip
import hashlib
import json
import math
import re
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "public/data"


def covers(coords, ra, dec):
    # Project the four corners onto the plane tangent at the catalog pin.
    d0 = math.radians(dec)
    points = []
    for a, d in coords:
        da, dr = math.radians(a - ra), math.radians(d)
        cd = math.cos(dr)
        z = math.sin(d0)*math.sin(dr) + math.cos(d0)*cd*math.cos(da)
        if z <= 0:
            return False
        points.append((cd*math.sin(da)/z,
                       (math.cos(d0)*math.sin(dr)-math.sin(d0)*cd*math.cos(da))/z))
    signs = [x*v-y*u for (x, y), (u, v) in zip(points, points[1:] + points[:1])]
    return min(signs) >= 0 or max(signs) <= 0


def build(sources, paths):
    records = json.loads((DATA / "rubin-targets.json").read_bytes())["positions"]
    pins = [r for r in records if r["visible"]]
    coverage = {r["id"]: [] for r in pins}
    for info, path in zip(sources, paths, strict=True):
        raw = path.read_bytes()
        if raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        if len(raw) != info["bytes"] or hashlib.sha256(raw).hexdigest() != info["sha256"]:
            raise ValueError("Archive response changed. Update the inventory only after review.")
        data = json.loads(raw)
        columns = [f["name"] for f in data["info"]]
        index = [columns.index(c) for c in ("productid","timmin","timmax","prvversion","posboundsstcs")]
        if len(data["data"]) != info["rows"]:
            raise ValueError("Unexpected inventory count")
        for row in data["data"]:
            uid, begin, end, ver, polygon = (row[k] for k in index)
            if not re.fullmatch(r"r\d{5}_p_v\d+_\d{3}[mp]\d{2}x\d+y\d+_f158-PRODUCT", uid):
                raise ValueError("Unexpected product " + uid)
            shape, *corners = polygon.split()
            if shape != "POLYGON" or len(corners) != 8:
                raise ValueError("Unexpected footprint shape")
            coords = [(float(x), float(y)) for x, y in zip(corners[::2], corners[1::2])]
            lo, hi = min(d for _, d in coords)-0.001, max(d for _, d in coords)+0.001
            for t in pins:
                if lo <= t["dec"] <= hi and covers(coords,t["ra"],t["dec"]):
                    coverage[t["id"]].append(dict(product=uid.removesuffix("-PRODUCT")+"_coadd.asdf",
                                                  start=begin, end=end, version=ver))
    matches = {}
    for key, items in coverage.items():
        if not items:
            continue
        # Prefer reprocessed data and span more than one observing day.
        ordered = sorted(items, key=lambda r:(tuple(map(int,r["version"].split("."))),
                                                r["start"],r["product"]), reverse=True)
        days = {}
        for row in ordered:
            days.setdefault(int(row["start"]), row)
        selected = list(days.values())[:4]
        if len(selected) < 4:
            selected += [r for r in ordered if r not in selected][:4-len(selected)]
        # Product versions can use different patch addresses for the same pin.
        cells = sorted({r["product"].split("_")[3] for r in items})
        if not all(re.fullmatch(r"\d{3}[mp]\d{2}x\d{2}y\d{2}", cell) for cell in cells):
            raise ValueError("Unexpected sky cell")
        matches[key] = dict(footprints=len(items), days=len(days), cells=cells, candidates=selected)
    return dict(format="newfrontiers.roman-footprints/1", sources=sources,
                scope="Public Roman level 3 F158 product polygons at visible Rubin search positions. "
                      "A footprint is a candidate. Check the native data and contributor mask. "
                      "At most four products per position, prioritizing recent processing and different dates.",
                planes=sum(s["rows"] for s in sources), pins=len(pins), matched=len(matches), positions=matches)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("responses", type=Path, nargs=3)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    target = DATA / "lead-coverage.json"
    previous = json.loads(target.read_bytes())
    inventory = build(previous["sources"], args.responses)
    if args.write:
        target.write_text(json.dumps(inventory, separators=(",", ":")) + "\n",
                          encoding="utf-8", newline="\n")
    elif previous != inventory:
        raise ValueError("Cross-reference changed")
    print(inventory["matched"], "positions with a footprint out of", inventory["pins"],
          "checked across", inventory["planes"], "F158 planes")
