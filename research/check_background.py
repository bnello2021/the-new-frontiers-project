"""Cross-check W44 using estimating equations rather than background.py's SVD.

Solve the source and sky equations simultaneously. In a ring fit only the
source equations involve disk data. Also solve the transposed system to map
one-sigma pixel perturbations directly into parameter errors. No extra trials.
"""

import hashlib
import json
import numpy as np
from scipy.ndimage import map_coordinates
import motion as m


def close(a, b):
    np.testing.assert_allclose(a, b, rtol=2e-8, atol=5e-7)


def check_case(record):
    key = record["record"]
    ref = json.loads(m.REFERENCE.read_text(encoding="utf-8"))[key]
    d = m.frame(key, "Difference")
    c = m.frame(key, "Science")
    x0, y0 = c["origin"] - np.linalg.inv(c["cd"]) @ ref["trajectory"]["offset"]
    close(record["predictionXY"], [x0, y0])
    yy, xx = np.indices(d["data"].shape, dtype=float)
    rr = (xx - x0)**2 + (yy - y0)**2
    valid = ((d["mask"] == 0) | (d["mask"] == 32)) & np.isfinite(d["data"])
    valid &= np.isfinite(d["var"]) & (d["var"] > 0)
    disk = valid & (rr <= 64)
    ring = valid & (rr >= 81) & (rr < 144)
    for label, use in zip(("disk", "ring"), (disk, ring)):
        assert int(use.sum()) == record[label]["used"]
        assert hashlib.sha256(bytes(use.ravel())).hexdigest() == record[label]["sha256"]
    use = disk | ring
    sky = np.stack([np.ones(use.sum()), xx[use] - x0, yy[use] - y0], axis=1)
    z, sigma = d["data"][use], np.sqrt(d["var"][use])
    central = disk[use, None]
    psf = d["psf"]
    px = [ref["target"][k]["xy"] for k in ("science", "template")] + [d["origin"]]
    samples = [map_coordinates(psf, [yy[use] + psf.shape[0]//2 - b,
                                      xx[use] + psf.shape[1]//2 - a], order=3) for a, b in px]
    s, t, p = samples
    signal = np.stack([s - t, (s + t)/2, p], axis=1) * central
    base = {}
    assert [row["sky"] for row in record["rows"]] == ["joint", "constant", "plane"]
    assert not record["exclusions"]
    for row in record["rows"]:
        kind = row["sky"]
        for label, n in [("pair", 2), ("extra", 3)]:
            fit = row[label]
            j = 1 if kind == "constant" else 3
            basis = np.column_stack([signal[:, :n], sky[:, :j]])
            score = np.column_stack([signal[:, :n],
                                     sky[:, :j] * (central if kind == "joint" else ~central)])
            score = score / sigma[:, None]
            normal = score.T @ (basis / sigma[:, None])
            coeff = np.linalg.solve(normal, score.T @ (z / sigma))
            impulse = np.linalg.solve(normal.T, np.eye(n+j)).T @ score.T
            cov = impulse @ impulse.T
            if kind == "joint":
                base[label] = (coeff[:n], impulse[:n])
            close(fit["amps"], coeff[:n])
            close(fit["sky"][:j], coeff[n:])
            close(fit["covariance"], cov[:n, :n])
            close(np.array(fit["skyCov"])[:j, :j], cov[n:, n:])
            close(fit["error"], np.linalg.norm(impulse[:n], axis=1))
            close(fit["ringError"], np.linalg.norm(impulse[:n, ring[use]], axis=1))
            close(fit["shift"], coeff[:n] - base[label][0])
            close(fit["shiftError"], np.linalg.norm(impulse[:n] - base[label][1], axis=1))
            close(fit["diskScore"], np.sum((((z - basis @ coeff) / sigma)[disk[use]])**2))
    print(key, "verified both models under all three sky choices")


if __name__ == "__main__":
    records = json.loads((m.PUBLIC / "review/background/checks.json").read_text(encoding="utf-8"))
    assert [r["record"] for r in records["cases"]] == ["RF0584", "RF0602"]
    for item in records["cases"]:
        check_case(item)
