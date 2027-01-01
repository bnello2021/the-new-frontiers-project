"""W44/R20. Six fixed-position sky comparisons on the archived R19 differences.

Default verifies a published run. An explicit --write saves the reference.
Requires Python 3.12, NumPy 2.3.5 and SciPy 1.16.3. No network access.
"""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/review/motion"
RESULT = ROOT / "public/review/background/checks.json"
PIN = "b53bc167ce6483e8211e48159872f8bb949dc709"
TARGETS = ("RF0584", "RF0602")
BACKGROUNDS = ("joint", "constant", "plane")
INPUTS = {
    "inputs.json": (141031, "e6bef810de66179bb1766cb11d691b0a298dd99682a4dfcfaf789f90d0bab9c6"),
    "measurements.npz": (1640890, "16b4fd1163b124694484ec5a59b1ccb216efdec96db85ec02f34350f2fb54d7d"),
    "checks.json": (107924, "6b3df322865f0098f921e09931c3c50bfd04c53e408ef486465ed1a7b9ff9104"),
    "motion.py": (25042, "f5c38ec62c71bf4fc5b2390dc5719ceb59cb9a163c1fc4fd89c6bcfa06e02797"),
}


def digest(b):
    return hashlib.sha256(b).hexdigest()


for name, (length, expected) in INPUTS.items():
    folder = ROOT / "research" if name == "motion.py" else SOURCE
    binary = (folder / name).read_bytes()
    if len(binary) != length or digest(binary) != expected:
        raise ValueError("W44 v1.13.0 input changed: " + name)

# Check the pinned measurement code before loading its numeric archive.
import motion as m  # noqa: E402

ARCHIVED = json.loads(m.REFERENCE.read_text(encoding="utf-8"))


def wls(design, variance):
    """Map the pixel values to weighted least-squares coefficients via SVD."""
    if (not np.all(np.isfinite(design)) or not np.all(np.isfinite(variance))
            or (variance <= 0).any() or len(variance) < design.shape[1]):
        raise ValueError("Invalid pixels or insufficient support")
    scale = np.sqrt(variance)
    u, s, vt = np.linalg.svd(design / scale[:, None], full_matrices=False)
    if s[-1] <= s[0] * max(design.shape) * np.finfo(float).eps:
        raise ValueError("Rank-deficient design")
    return ((vt.T / s) @ u.T) / scale


def maps(source, sky_disk, sky_ring, disk_var, ring_var, kind):
    """Return coefficients as functions of [disk, ring] in that exact order."""
    n = source.shape[1]
    if kind == "joint":
        full = wls(np.column_stack([source, sky_disk]), disk_var)
        aug = np.pad(full, ((0, 0), (0, len(ring_var))))
        return aug[:n], aug[n:]
    if kind not in BACKGROUNDS:
        raise ValueError("Unknown sky estimator")
    k = 1 if kind == "constant" else 3
    outer = wls(sky_ring[:, :k], ring_var)
    inner = wls(source, disk_var)
    sky = np.pad(outer, ((0, 3 - k), (len(disk_var), 0)))
    # The outer fit is frozen. All inner pixels see the same uncertain sky.
    weights = np.column_stack([inner, -inner @ sky_disk[:, :k] @ outer])
    return weights, sky


def covariance(weights, variance):
    return (weights * variance) @ weights.T


def errors(weights, variance):
    return np.sqrt(np.sum(weights**2 * variance, axis=1))


def masks(im, center):
    x, y = m.grids(im)
    radius = np.hypot(x - center[0], y - center[1])
    ok = np.isfinite(im["data"]) & np.isfinite(im["var"]) & (im["var"] > 0)
    ok &= np.isin(im["mask"], [0, 32])
    disk = radius <= 8
    ring = (radius >= 9) & (radius < 12)
    return disk & ok, ring & ok, disk, ring


def background_columns(x, y, at, use):
    return np.column_stack([np.ones(use.sum()), x[use] - at[0], y[use] - at[1]])


def selection_info(mask, raw):
    return dict(used=int(mask.sum()), excluded=int((raw & ~mask).sum()),
                sha256=digest(mask.astype(np.uint8).tobytes(order="C")))


def measure(record):
    # These are measured science and template centers, not R19's alternative
    # timing prediction. The source prediction only sets the center of the mask.
    saved = ARCHIVED[record]["target"]
    center = m.pixel(m.frame(record, "Science"), -m.vec(m.rigid(record)["offset"]))
    im = m.frame(record, "Difference")
    disk, ring, raw_disk, raw_ring = masks(im, center)
    x, y = m.grids(im)
    inside = background_columns(x, y, center, disk)
    outside = background_columns(x, y, center, ring)
    pos = [saved["science"]["xy"], saved["template"]["xy"], im["origin"]]
    s, t, peak = [m.psfshape(im["psf"], p, x[disk], y[disk]) for p in pos]
    shape = np.column_stack([s - t, (s + t) / 2.0, peak])
    yobs = np.r_[im["data"][disk], im["data"][ring]]
    dv, rv = im["var"][disk], im["var"][ring]
    v = np.r_[dv, rv]
    result = dict(
        record=record, diaSourceId=m.CASES[record]["alert"]["diaSourceId"],
        predictionXY=m.arr(center), scienceXY=m.arr(pos[0]), templateXY=m.arr(pos[1]),
        alertXY=m.arr(pos[2]), disk=selection_info(disk, raw_disk),
        ring=selection_info(ring, raw_ring), rows=[], exclusions=[]
    )
    baseline = {}
    for kind in BACKGROUNDS:
        row = {"sky": kind}
        for model, n in (("pair", 2), ("extra", 3)):
            try:
                weights, sky = maps(shape[:, :n], inside, outside, dv, rv, kind)
            except ValueError as exc:
                if kind == "joint":
                    raise
                result["exclusions"].append(dict(sky=kind, fit=model, reason=str(exc)))
                continue
            if kind == "joint":
                baseline[model] = weights
            difference = weights - baseline[model]
            coef, bg = weights @ yobs, sky @ yobs
            residual = yobs[:len(dv)] - inside @ bg - shape[:, :n] @ coef
            cov = covariance(weights, v)
            row[model] = dict(
                amps=m.arr(coef), error=m.arr(errors(weights, v)),
                shift=m.arr(difference @ yobs), shiftError=m.arr(errors(difference, v)),
                sky=m.arr(bg), skyError=m.arr(errors(sky, v)),
                skyCov=m.arr(covariance(sky, v)), covariance=m.arr(cov),
                ringError=m.arr(errors(weights[:, len(dv):], rv)),
                diskScore=float(np.sum(residual**2 / dv)),
            )
            if kind == "joint" and result["disk"]["excluded"] == 0:
                r19 = saved["difference"]["combo" if model == "pair" else "withOffset"]
                for value, ref in [(coef, r19["amps"]), (errors(weights, v), r19["err"]),
                                   (bg[0], r19["bg"]), (row[model]["diskScore"], r19["chi"])]:
                    np.testing.assert_allclose(value, ref, atol=2e-6, rtol=1e-6)
        result["rows"].append(row)
    return result


def describe(result):
    print(result["record"], "disk", result["disk"]["used"], "annulus", result["ring"]["used"],
          "exclusions", result["exclusions"], flush=True)
    for row in result["rows"]:
        parts = []
        for k, i in (("pair", 1), ("extra", 1), ("extra", 2)):
            if k in row:
                v = row[k]
                parts.append(f'{v["amps"][i]:+.2f} +/- {v["error"][i]:.2f} '
                             f'(shift {v["shift"][i]:+.2f} +/- {v["shiftError"][i]:.2f})')
        print(row["sky"], " | ".join(parts), flush=True)


def run():
    runs = []
    for record in TARGETS:
        result = measure(record)
        describe(result)
        runs.append(result)
    return dict(
        task="W44", run="R20", inputRevision=PIN,
        inputs={k: {"bytes": size, "sha256": sha} for k, (size, sha) in INPUTS.items()},
        columns=["odd displacement amplitude", "net change", "extra at alert if present"],
        skyColumns=["intercept at prediction", "x slope", "y slope"],
        units={"amps": "nJy", "covariance": "nJy^2", "sky": "nJy/pixel, slopes per pixel",
               "xy": "zero-based difference cutout pixels", "shift": "nJy from joint"},
        assumptions="Independent pixels with supplied variance, fixed PSFs and centers. "
                    "All fits share the same pixels within each field. Signed shifts use paired errors.",
        selection="Disk r <= 8, ring 9 <= r < 12. Mask 0 or 32. Finite data and positive finite variance. "
                  "Pixel hashes cover the full row-major mask, one byte per pixel, 0 excluded or 1 used.",
        cases=runs,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="replace the archived W44 comparison")
    args = parser.parse_args()
    output = run()
    encoded = json.dumps(output, indent=2, allow_nan=False, ensure_ascii=False) + "\n"
    if args.write:
        RESULT.parent.mkdir(exist_ok=True, parents=True)
        RESULT.write_text(encoded, encoding="utf-8", newline="\n")
    else:
        m.compare(output, json.loads(RESULT.read_text(encoding="utf-8")), "R20")
        print("Verified all six W44 comparisons, covariances and pixel masks.")
