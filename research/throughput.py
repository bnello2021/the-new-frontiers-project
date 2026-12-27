"""Offline R17 signal response. See throughput-plan.md. Never requests the archive."""
import argparse
import csv
from hashlib import sha256
from io import BytesIO, StringIO
import json
import math
from pathlib import Path
from statistics import mean
from urllib.parse import unquote

import numpy as np
from PIL import Image
from archive import SOURCES, read_strip
from detector import blur
from external import crop
from sector_fit import METHODS, variants
from signals import normalize

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "public"
Y, X = np.mgrid[:128, :128].astype("f8")
CATALOG = "8f9b6c663ef64f1f08509e5eeb0e567d9685e6209eb7acafb25eda4bc3f0cd1b"
TRANSFORMS = {
    "sector_fit.py": "7c42db3b77438af3130b30ce9ae8d893880c0e0a2e01e07701fe37d2a8c63847",
    "signals.py": "fa015fb20d5e84fb9430637865c37c37243518657f7073a3eb7e6a08ada7d9cc"
}


def check(path, digest):
    body = path.read_bytes()
    if sha256(body).hexdigest() != digest:
        raise ValueError(f"Unexpected input {path.name}")
    return body


def scenes(archive):
    for file, digest in TRANSFORMS.items():
        check(ROOT / "research" / file, digest)
    catalog = json.loads(check(WEB / "data/sector-catalog.json", CATALOG))
    records = [r for r in catalog["records"] if r["einsteinArcsec"]]
    assert len(records) == 8
    for row in records:
        radius = row["einsteinArcsec"] / catalog["pixelArcsec"]
        raw = check(WEB / unquote(row["pixels"][1:]), row["file"]["sha256"])
        yield row, 0, row["code"], np.load(BytesIO(raw), allow_pickle=False), row["center"], radius
    if not archive:
        return
    SOURCES.update(json.loads((ROOT / "research/sector-sources.json").read_bytes()))
    start, a = read_strip(archive, "C30")
    same, b = read_strip(archive, "C31")
    assert start == same
    for row in records:
        radius = row["einsteinArcsec"] / catalog["pixelArcsec"]
        assert len(row["controls"]) == 8
        for i, ref in enumerate(row["controls"], 1):
            x, y = ref["x"], ref["y"]
            raw, _, _, pos = crop((start, a, b), x, y)
            yield row, i, f"C3-{x:04d}-{y:04d}", raw, pos, radius


def lens(at, radius, angle, noise):
    x, y = X - at[0], Y - at[1]
    a = math.radians(angle)
    offset = .25 * radius
    factor = 1 - radius / np.maximum(np.hypot(x, y), 1e-6)
    d2 = (x * factor - offset * math.cos(a))**2 + (y * factor - offset * math.sin(a))**2
    core = np.exp(-.5 * d2 / 1.5**2).astype("f4")
    ratio = np.sqrt(noise[0] * noise[1]) / noise
    return np.stack([blur(core, sigma) * s for s, sigma in zip(ratio, (1.15, 1.4))])


def coefficient(frame, signal):
    signal = signal.astype("f8")
    return float(np.sum(frame * signal) / np.sum(signal**2))


def shift(x, y):
    if x is None or y is None:
        return None
    return round(math.dist(x, y), 5)


def preview(sky, template, plus, zero):
    # Original uses a fixed asinh stretch. Differences use a common signed asinh scale.
    # Zero is charcoal, excess is warm white and loss is cyan.
    original = np.clip(.115 + .35 * np.arcsinh(sky / 3), 0, 1)[..., None]
    background = np.array([.09, .118, .166])
    positive, negative = np.array([1, .873, .704]), np.array([.25, .91, .95])

    def signed(values):
        v = np.clip(np.arcsinh(values / .19) / np.arcsinh(3 / .19), -1., 1.)[..., None]
        return background + np.maximum(v, 0) * (positive - background) + np.maximum(-v, 0) * (negative - background)
    stages = [np.repeat(original, 3, axis=3), signed(template)]
    stages += [signed(plus[m] - zero[m]) for m in ("all", "guard")]
    pixels = np.vstack([np.hstack([u[i] for u in stages]) for i in range(2)])
    stream = BytesIO()
    Image.fromarray(np.uint8(np.rint(255 * pixels))).save(stream, format="PNG")
    return stream.getvalue()


def shoot(row, i, label, raw, at, radius, store):
    data, noise = normalize(raw[:, ::-1, :])
    zero, centers = variants(data)
    if i == 0:
        assert centers == row["centers"], label
    else:
        assert centers == row["controls"][i-1]["centers"], label
    for angle in range(0, 360, 30):
        signal = lens(at, radius, angle, noise)
        for level in (3., .5):
            s = signal * level
            plus, high = variants(data + s)
            minus, low = variants(data - s)
            if not i and angle == 0 and level == 3.:
                store("examples/response-" + row["code"] + ".png", preview(data, s, plus, zero))
            for j in range(2):
                x, y, z = centers[j], high[j], low[j]
                record = dict(code=row["code"], placement=i, sky=label, radius=round(radius, 6),
                              angle=angle, amplitude=level, visit=j+1,
                              baseFit=int(x is not None), plusFit=int(y is not None), minusFit=int(z is not None),
                              plusShift=shift(x, y), minusShift=shift(x, z))
                for m in METHODS:
                    p = coefficient(plus[m][j] - zero[m][j], s[j])
                    n = coefficient(zero[m][j] - minus[m][j], s[j])
                    if m == "raw":
                        assert max(abs(1 - p), abs(1 - n)) < 1e-5, (label, p, n)
                    record[m + "Plus"] = round(p, 7)
                    record[m + "Minus"] = round(n, 7)
                yield record


def avg(a):
    return round(mean(a), 6)


def describe(rows):
    out = {}
    for m in METHODS:
        p = [t[m + "Plus"] for t in rows]
        n = [t[m + "Minus"] for t in rows]
        out[m] = {"positive": avg(p), "negative": avg(n),
                  "asymmetry": avg(abs(x - y) for x, y in zip(p, n)),
                  "minimum": min(p), "maximum": max(p)}
    out["diff"] = avg(t["guardPlus"] - t["allPlus"] for t in rows)
    out["noBaseFit"] = sum(not t["baseFit"] for t in rows)
    out["fitFlips"] = sum(t["plusFit"] != t["baseFit"] or t["minusFit"] != t["baseFit"] for t in rows)
    out["n"] = len(rows)
    return out


def summarize(rows, controls):
    def rates(subset):
        return {name: describe([r for r in subset if r["amplitude"] == level])
                for name, level in (("primary", 3.), ("weak", .5))}
    def per_group(a, c):
        return [t for t in a if t["code"] == c]
    targets = []
    for key in dict.fromkeys(r["code"] for r in rows):
        batch = per_group(rows, key)
        target = {"code": key, "radiusPixels": batch[0]["radius"], **rates(batch)}
        if not controls:
            target["image"] = "/examples/response-" + key.replace("+", "%2B") + ".png"
            target["angles"] = []
            for angle in range(0, 360, 30):
                turns = [t for t in batch if t["amplitude"] == 3 and t["angle"] == angle]
                assert len(turns) == 2
                target["angles"].append([angle, avg(t["allPlus"] for t in turns),
                                         avg(t["guardPlus"] for t in turns)])
        targets.append(target)
    result = {"study": "R17", "set": "comparison" if controls else "catalog",
              "groups": len(targets), "uniqueSkies": len(set(r["sky"] for r in rows)),
              "placements": len(set((t["code"], t["placement"]) for t in rows)),
              "higher": sum(t["primary"]["diff"] > 0 for t in targets),
              "source": "/data/sector-catalog.json", "anglesColumns": ["degrees", "allPositive", "guardPositive"],
              "meaning": "Projection of the change after refitting onto the added template, relative to its original squared norm. One means unchanged projection. Not flux, detection probability or evidence of a lens.",
              "limits": "Two visits, both signs and 12 angles per placement share one background. Catalog radii set the scale, with no fit to the objects. Comparison placements can reuse positions.",
              **rates(rows), "records": targets}
    assert result["groups"] == 8 and result["uniqueSkies"] == (56 if controls else 8)
    return result


def run(archive, dest):
    def store(rel, content):
        if dest:
            path = dest / rel
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(content)
        elif (WEB / rel).read_bytes() != content:
            raise ValueError(f"{rel} differs from the published release")
    rows = []
    for j, scene in enumerate(scenes(archive), 1):
        rows.extend(shoot(*scene, store))
        if j % 8 == 0:
            print(j, "placements complete", flush=True)
    for controls in ([False, True] if archive else [False]):
        included = [t for t in rows if bool(t["placement"]) == controls]
        assert len(included) == (64 if controls else 8) * 48
        key = "data/response-comparisons" if controls else "data/response"
        table = StringIO()
        writer = csv.DictWriter(table, fieldnames=list(included[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(included)
        store(key + ".csv", table.getvalue().encode())
        output = summarize(included, controls)
        store(key + ".json", (json.dumps(output, separators=(",", ":"), allow_nan=False) + "\n").encode())
        print(output["set"], output["primary"], "higher", output["higher"], flush=True)
    print("Wrote output files" if dest else "All published files match")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--archive", type=Path, help="Also evaluate comparisons using previously verified C30/31 strips.")
    p.add_argument("--dest", type=Path, help="Write to this directory. Otherwise compare against published files.")
    args = p.parse_args()
    run(args.archive, args.dest)
