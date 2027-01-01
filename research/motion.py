"""R19. Repeat the local pixel measurements for RF0584 and RF0602.

Run with Python 3.12, NumPy and SciPy. No network, credentials or unpickling.
The saved JSON is a numerical reference, independent of the editorial summary.
See motion.md for definitions, attribution, model limitations and selection.
"""

import argparse
import hashlib
import json
import math
from datetime import datetime, timezone, timedelta
from pathlib import Path

import numpy as np
from scipy import ndimage
from scipy.optimize import least_squares

PUBLIC = Path(__file__).resolve().parents[1] / "public"
ROOT = PUBLIC / "review/motion"
REFERENCE = ROOT / "checks.json"
INPUT_HASH = "e6bef810de66179bb1766cb11d691b0a298dd99682a4dfcfaf789f90d0bab9c6"


def checked(path, expected):
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError("Unexpected input digest for " + path.name)


checked(ROOT / "inputs.json", INPUT_HASH)
INPUT = json.loads((ROOT / "inputs.json").read_text(encoding="utf-8"))
CASES = INPUT["cases"]
checked(ROOT / "measurements.npz", INPUT["archive"]["sha256"])
with np.load(ROOT / "measurements.npz", allow_pickle=False) as archive:
    ARRAYS = {
        k: array.astype(np.uint32 if k.endswith("_mask") else float)
        for k, array in archive.items()
    }


def image(prefix, fields):
    return {field: ARRAYS[prefix + "_" + field] for field in fields.split()}


def frame(k, f):
    return image(k + "-" + f, "data var mask psf origin cd")


def rom(n):
    return image(n, "data mask origin cd")


def year(utc):
    begin = datetime(utc.year, 1, 1, tzinfo=timezone.utc)
    return utc.year + (utc - begin) / (begin.replace(year=utc.year + 1) - begin)


def en(coord, ref):
    """Local tangent approximation valid for these few-arcsecond displacements."""
    return (
        np.array(
            [(coord[0] - ref[0]) * math.cos(math.radians(ref[1])), coord[1] - ref[1]]
        )
        * 3600.0
    )


def add(pos, v):
    return (
        np.array(pos) + np.array([v[0] / math.cos(math.radians(pos[1])), v[1]]) / 3600.0
    )


def arr(v):
    return np.asarray(v).tolist()


def rigid(k):
    """Use only the pre-alert position series to predict the direct center."""
    case = CASES[k]
    al = case["alert"]
    # The stored UTC was converted with astropy.time.Time(scale='tai').
    when = datetime.fromisoformat(al["observed"])
    tm = year(when)
    pin = case["pin"]
    loc = [al["ra"], al["dec"]]
    table = case["astrometry"]["epochs"]
    if k == "RF0584":
        t = case["astrometry"]["anchor"]
        ref = [t["ra_roman"], t["dec_roman"]]
        yr = t["t_roman"]
        pm = [t["comb_pmx"], t["comb_pmy"]]
        points = [[v["epoch"], v["dx_mas"], v["dy_mas"], v["sigma_mas"]] for v in table]
        pos = add(ref, np.array(pm) * (tm - yr) / 1000)
        altpm = np.array([t["pmx"], t["pmy"]])
        altpos = add(ref, altpm * (tm - yr) / 1000)
    else:
        ref = [table[-1]["ra_deg"], table[-1]["dec_deg"]]
        yr = table[-1]["epoch"]
        points = [
            [
                t["epoch"],
                *arr(1000.0 * en([t["ra_deg"], t["dec_deg"]], ref)),
                max(4.0, t["sigma_mas"]),
            ]
            for t in table
        ]
        tt = np.asarray(points)
        w = 1 / tt[:, 3]
        b = np.column_stack([np.ones(len(tt)), tt[:, 0] - yr])
        fit = np.linalg.lstsq(w[:, None] * b, w[:, None] * tt[:, 1:3], rcond=None)[0]
        pm = arr(fit[1])
        pos = add(ref, (fit[0] + fit[1] * (tm - yr)) / 1000.0)
        altpm = (tt[1, 1:3] - tt[0, 1:3]) / (tt[1, 0] - tt[0, 0])
        altpos = add(ref, altpm * (tm - yr) / 1000.0)
    # A second check fits each position series with the last epoch omitted.
    # A uses offsets relative to its published reference and B uses HST plus
    # two Roman dates only. This does not remove common astrometric errors.
    sub = np.array(sorted(points)[:-1])
    subw = 1 / sub[:, 3]
    design = np.column_stack([np.ones(len(sub)), sub[:, 0] - yr])
    ab = np.linalg.lstsq(
        subw[:, None] * design, subw[:, None] * sub[:, 1:3], rcond=None
    )[0]
    earlier = add(ref, (ab[0] + ab[1] * (tm - yr)) / 1000.0)
    return dict(
        omitLatest=arr(earlier),
        changeOmitLatest=norm(en(earlier, pos)),
        ref=ref,
        year=yr,
        pin=pin,
        pm=pm,
        series=points,
        epoch=tm,
        alert=loc,
        prediction=arr(pos),
        predFromPin=arr(en(pos, pin)),
        alertFromPin=arr(en(loc, pin)),
        offset=arr(en(loc, pos)),
        altPM=arr(altpm),
        altPrediction=arr(altpos),
        alternative=arr(en(loc, altpos)),
        utc=al["observed"],
    )


def roman_check(row, mot):
    """A simple radial Gaussian and constant sky. This is a centroid check only."""
    im = rom(row["prefix"])
    x, y = grids(im)
    x0, y0 = im["origin"]
    core = np.hypot(x - x0, y - y0) <= 4
    valid = core & (im["mask"] != 0) & np.isfinite(im["data"])
    x, y, z = x[valid], y[valid], im["data"][valid]
    if len(z) < 20:
        raise ValueError("Insufficient Roman pixels")

    def diff(p):
        xc, yc, s, sky, a = p
        return sky + a * np.exp(-((x - xc) ** 2 + (y - yc) ** 2) / (2 * s * s)) - z

    sky = np.median(z)
    opt = least_squares(
        diff,
        [x0, y0, 1.0, sky, z.max() - sky],
        bounds=([x0 - 3, y0 - 3, 0.4, -np.inf, 0], [x0 + 3, y0 + 3, 3, np.inf, np.inf]),
    )
    if not opt.success or np.any(opt.active_mask):
        raise ValueError("Bounded or failed Roman fit")
    when = datetime(1858, 11, 17, tzinfo=timezone.utc) + timedelta(days=row["mjd"])
    pred = (
        vec(mot["predFromPin"]) + vec(mot["pm"]) * (year(when) - mot["epoch"]) / 1000.0
    )
    delta = plane(im, opt.x[:2])
    counts = [int(mask).bit_count() for mask in im["mask"][valid]]
    return dict(
        prefix=row["prefix"],
        date=row["date"],
        band=row["band"],
        covered=len(x),
        total=int(core.sum()),
        minContributors=min(counts),
        maxContributors=max(counts),
        centroid=arr(opt.x[:2]),
        fromPin=arr(delta),
        predicted=arr(pred),
        errorArcsec=norm(delta - pred),
        sigmaPx=opt.x[2],
    )


def grids(img):
    y, x = np.indices(img["data"].shape)
    return x, y


def pixel(img, v):
    return img["origin"] + np.linalg.solve(img["cd"], v)


def plane(img, p):
    return img["cd"] @ (p - img["origin"])


def qr(terms, z, var):
    X = np.column_stack(terms)
    M = X / np.sqrt(var[:, None])
    beta = np.linalg.lstsq(M, z / np.sqrt(var), rcond=None)[0]
    c = np.linalg.inv(M.T @ M)
    resid = (z - X @ beta) / np.sqrt(var)
    return beta, c, resid, float(resid @ resid)


def psfshape(psf, pos, x, y):
    h, w = psf.shape
    return ndimage.map_coordinates(
        psf,
        [y - pos[1] + h // 2, x - pos[0] + w // 2],
        order=3,
        mode="constant",
        cval=0.0,
    )


def design(img, c, r=8, bg=1, mask=False):
    x, y = grids(img)
    a, v = img["data"], img["var"]
    valid = np.hypot(x - c[0], y - c[1]) <= r
    valid &= (v > 0) & np.isfinite(a) & np.isfinite(v)
    if mask:
        valid &= (img["mask"] & ~np.uint32(32)) == 0
    x, y, z, v = x[valid].astype(float), y[valid].astype(float), a[valid], v[valid]
    cols = [np.ones(len(x))]
    if bg:
        cols += [x - c[0], y - c[1]]
    return x, y, z, v, cols


def fit(img, start, r=8, bg=1, mask=False):
    x, y, z, v, b = design(img, start, r, bg, mask)

    def test(p):
        return qr([psfshape(img["psf"], p, x, y)] + b, z, v)

    opt = least_squares(
        lambda p: test(p)[2],
        start,
        bounds=(start - 2, start + 2),
        xtol=1e-10,
        ftol=1e-10,
    )
    coeff, c, res, chi = test(opt.x)
    if not opt.success:
        raise ValueError("Direct fit failed")
    cp = np.linalg.inv(opt.jac.T @ opt.jac)
    return dict(
        boundary=bool(np.any(opt.active_mask)),
        xy=arr(opt.x),
        offset=arr(plane(img, opt.x)),
        amplitude=coeff[0],
        error=np.sqrt(c[0, 0]),
        chi=chi,
        dof=len(x) - len(b) - 3,
        xyError=arr(np.sqrt(cp.diagonal())),
        unc=arr(np.sqrt(np.diag(img["cd"] @ cp @ img["cd"].T))),
        sky=coeff[1],
    )


def force(img, center, at, r=8, bg=1, mask=False):
    x, y, z, v, b = design(img, center, r, bg, mask)
    val, c, res, chi = qr([psfshape(img["psf"], at, x, y)] + b, z, v)
    return dict(
        amp=val[0],
        err=np.sqrt(c[0, 0]),
        snr=val[0] / np.sqrt(c[0, 0]),
        chi=chi,
        n=len(x),
        sky=val[1],
    )


def vec(t):
    return np.asarray(t, dtype=float)


def norm(t):
    return float(np.linalg.norm(t))


def angle(a, b):
    return float(
        np.rad2deg(np.arccos(np.clip(np.dot(a, b) / norm(a) / norm(b), -1, 1)))
    )


def psf_delta(im, base, ps, pt, r=8, bg=1, mask=False):
    # Separate odd (displacement) and even (amplitude) effects.
    x, y, z, v, b = design(im, base, r, bg, mask)
    if bg < 0:
        b = []

    def pix(p):
        return psfshape(im["psf"], p, x, y)

    s, t = pix(ps), pix(pt)
    at = pix(im["origin"])
    on = pix(base)
    odd = s - t
    even = (s + t) * 0.5

    def solve(cols):
        p, c, res, score = qr(cols + b, z, v)
        return {
            "amps": arr(p[: len(cols)]),
            "err": arr(np.sqrt(np.diag(c))[: len(cols)]),
            "chi": score,
            "bg": p[len(cols)] if b else 0.0,
        }

    full = solve([odd, even])
    free = solve([at])
    expected = solve([on])
    fixed = solve([odd])
    grad = []
    mid = (ps + pt) * 0.5
    for delta in (np.array([0.01, 0]), np.array([0, 0.01])):
        grad.append((pix(mid + delta) - pix(mid - delta)) / 0.02)
    linear = solve([pix(mid), *grad])
    return dict(
        combo=full,
        motion=fixed,
        atAlert=free,
        atStar=expected,
        gradient=linear,
        withOffset=solve([odd, even, at]),
        flexibleOffset=solve([pix(mid), *grad, at]),
        count=len(x),
        atAlertPerUnit=qr([at] + b, odd, v)[0][0],
    )


def aper(im, base, r):
    x, y = grids(im)
    rr = np.hypot(x - base[0], y - base[1])
    keep = rr <= r
    ring = (rr >= 9) & (rr < 12)
    d = im["data"]
    v = im["var"]
    sky = np.median(d[ring])
    delta = (d[keep] - sky).sum()
    err = np.sqrt(
        v[keep].sum() + np.pi / 2 * keep.sum() ** 2 * v[ring].sum() / ring.sum() ** 2
    )
    return dict(
        radius=r,
        n=int(keep.sum()),
        net=delta,
        formal=err,
        sky=sky,
        without=d[keep].sum(),
    )


def measure(k, frames=None, control=False, center=None):
    if frames is None:
        frames = [frame(k, i) for i in ["Science", "Template", "Difference"]]
    s, t, d = frames
    assert all(
        np.allclose(im["cd"], s["cd"], atol=1e-8)
        and np.allclose(im["origin"], s["origin"], atol=0.0001)
        for im in frames
    )
    mot = rigid(k) if not control else None
    c = pixel(s, -vec(mot["offset"])) if mot else s["origin"]
    if center is not None:
        c = vec(center)
    sc = fit(s, c)
    te = fit(t, c)
    u = vec(sc["xy"])
    v = vec(te["xy"])
    separation = vec(sc["offset"]) - vec(te["offset"])
    results = psf_delta(d, c, u, v)
    out = {
        "science": sc,
        "template": te,
        "shift": arr(separation),
        "size": norm(separation),
        "difference": results,
        "estimate": results["atAlertPerUnit"] * (sc["amplitude"] + te["amplitude"]) / 2,
        "radii": [aper(d, c, r) for r in [4, 6, 8]],
        "directDelta": sc["amplitude"] - te["amplitude"],
        "directErr": math.hypot(sc["error"], te["error"]),
    }
    if not control:
        bias = vec(sc["offset"]) + vec(mot["offset"])
        out.update(
            scienceResidual=arr(bias),
            directSep=norm(bias),
            alertSep=norm(mot["offset"]),
            pmAngle=angle(separation, mot["pm"]),
            alertAngle=angle(mot["offset"], mot["pm"]),
            differenceAtPredicted=force(d, c, c),
            nativeAtAlert=force(d, c, s["origin"]),
        )
        alt = []
        for radius in [6, 8, 10]:
            for bg in [-1, 0, 1]:
                fs, ft = [fit(r, c, radius, max(0, bg)) for r in [s, t]]
                for source in ["free", "predicted"]:
                    ps = vec(fs["xy"]) if source == "free" else c
                    other = psf_delta(d, c, ps, vec(ft["xy"]), radius, bg)
                    alt.append(
                        dict(
                            r=radius,
                            sky={-1: "zero", 0: "flat", 1: "plane"}[bg],
                            source=source,
                            off=norm(vec(fs["offset"]) + vec(mot["offset"])),
                            amp=other["combo"]["amps"][1],
                            sigma=other["combo"]["err"][1],
                            offsetAmp=other["withOffset"]["amps"][2],
                            offsetError=other["withOffset"]["err"][2],
                            flexibleAmp=other["flexibleOffset"]["amps"][3],
                            flexibleError=other["flexibleOffset"]["err"][3],
                            moveAMP=other["combo"]["amps"][0],
                            advantage=other["motion"]["chi"] - other["combo"]["chi"],
                            betterThanFlux=other["atStar"]["chi"]
                            - other["motion"]["chi"],
                            bias=other["atAlertPerUnit"]
                            * (fs["amplitude"] + ft["amplitude"])
                            / 2,
                        )
                    )
        out["sensitivity"] = alt
    return out


def comparison(key, measured):
    """Compare amplitudes without assuming the controls are stationary."""

    def extract(m):
        s, t = m["science"], m["template"]
        delta = m["difference"]["combo"]["amps"][1]
        return dict(
            shift=m["size"],
            vector=m["shift"],
            science=s["amplitude"],
            template=t["amplitude"],
            comboChange=delta,
            mismatch=(m["directDelta"] - delta) / t["amplitude"],
            boundary=s["boundary"] or t["boundary"],
        )

    remeasured = measure(key, control=True, center=measured["science"]["xy"])
    return dict(id=key, primary=extract(measured), recentered=extract(remeasured))


def controls(k, target):
    case = CASES[k]
    selection = case["controls"]
    controls = []
    for row in selection["candidates"]:
        # Recheck eligibility on the logged nearest candidates in separation order.
        if str(row["visit"]) != case["alert"]["visit"]:
            reason = "other visit"
        elif row["detector"] != case["alert"]["detector"]:
            reason = "other detector"
        elif row["flags"] or not row["has_stamp"]:
            reason = "flag, moving ID or no stamp"
        elif any(
            not row[name + "Err"]
            or row[name] is None
            or row[name] / row[name + "Err"] <= 10
            for name in ["scienceFlux", "templateFlux"]
        ):
            reason = "faint"
        elif len(controls) >= 12:
            reason = "limit"
        else:
            reason = "test"
        if row["reason"] != reason:
            raise ValueError("Selection mismatch " + row["id"])
        if reason == "test":
            i = row["id"]
            controls.append(comparison(i, measure(i, control=True)))

    def med(mode):
        values = [t[mode] for t in controls]

        def stats(field):
            samples = [x[field] for x in values]
            return [min(samples), np.median(samples), max(samples)]

        return dict(
            mismatch=stats("mismatch"),
            shift=stats("shift"),
            vector=arr(np.median([v["vector"] for v in values], axis=0)),
            atBound=sum(v["boundary"] for v in values),
        )

    return dict(
        target=comparison(k, target),
        sample=controls,
        primary=med("primary"),
        recentered=med("recentered"),
    )


def diagnostics(k, mot, t):
    """Check masks, axis, PSF mismatch, offset residual and geometric projection."""
    s, r, d = (frame(k, f) for f in ["Science", "Template", "Difference"])
    c = pixel(s, -vec(mot["offset"]))
    ps, pt = vec(t["science"]["xy"]), vec(t["template"]["xy"])
    a = fit(s, c, mask=True)
    b = fit(r, c, mask=True)
    masked = psf_delta(d, c, vec(a["xy"]), vec(b["xy"]), mask=True)
    center = (pt + c) * 0.5
    mid = psf_delta(d, center, ps, pt)
    # Rotate the displacement through +/-90 and 180 degrees at fixed midpoint.
    middle = (ps + pt) / 2
    v = (ps - pt) / 2
    at = d["origin"]
    rotations = []
    x, y, z, var, bg = design(d, c)

    def shape(pos):
        return psfshape(d["psf"], pos, x, y)

    for degrees in [0, 90, 180, 270]:
        n = math.radians(degrees)
        dv = np.array([[math.cos(n), -math.sin(n)], [math.sin(n), math.cos(n)]]) @ v
        odd = shape(middle + dv) - shape(middle - dv)
        amps, cov, res, chi = qr([odd] + bg, z, var)
        # Constant brightness and no noise. Project the signed pair onto the alert PSF.
        reference = (t["science"]["amplitude"] + t["template"]["amplitude"]) / 2
        peak = qr([shape(at)] + bg, odd * reference, var)[0][0]
        physical = chi if amps[0] >= 0 else qr(bg, z, var)[3]
        rotations.append(
            dict(
                degrees=degrees,
                assumedFlux=reference,
                apparentFluxAtAlert=peak,
                fit=amps[0],
                nonnegativeScore=physical,
            )
        )
    # A first-order spatial expansion has no prespecified direction.
    gradients = t["difference"]["gradient"]["amps"][1:]
    direction = d["cd"] @ vec(gradients)
    # Independent of the fitted separation direction, conditional on the midpoint.
    # Substitute a Gaussian of matching circular mean PSF width as another stress test.
    m = CASES[k]["alert"]
    psf = d["psf"]
    yy, xx = np.indices(psf.shape)
    rr = (xx - psf.shape[1] // 2) ** 2 + (yy - psf.shape[0] // 2) ** 2
    width = np.sqrt((psf * rr).sum() / 2 / psf.sum())
    g = np.exp(-rr / (2 * width**2))
    gaussian = psf_delta(dict(d, psf=g / g.sum()), c, ps, pt)
    # Compare with the same fits at the opposite point and 90 degrees away.
    # These positions share pixels. This is not a source search or a null test.
    off_axis = []
    for n in range(4):
        p = d["origin"] - middle
        for _ in range(n):
            p = np.array([-p[1], p[0]])
        amplitude, cov, _, score = qr(
            [shape(ps) - shape(pt), (shape(ps) + shape(pt)) / 2, shape(middle + p)]
            + bg,
            z,
            var,
        )
        off_axis.append(
            dict(
                degrees=90 * n, extra=amplitude[2], error=np.sqrt(cov[2, 2]), chi=score
            )
        )
    # Project a shift along the prior direction alone at the measured length.
    prior = np.linalg.solve(d["cd"], vec(mot["pm"]) / norm(mot["pm"]) * t["size"])
    aligned = psf_delta(d, c, c, c - prior)
    return dict(
        maskDiscarded={
            name: int(len(design(im, c)[0]) - len(design(im, c, mask=True)[0]))
            for name, im in zip(["Science", "Template", "Difference"], [s, r, d])
        },
        masked=masked,
        midpoint=mid,
        gaussian=gaussian,
        widthPixels=width,
        priorAxis=aligned,
        rotations=rotations,
        offsetRotations=off_axis,
        gradientAngle=angle(direction, mot["pm"]),
        altDistance=norm(mot["alternative"]),
        psfFluxOverError=m["psfFlux"] / m["psfFluxErr"],
        apertureOverError=m["apFlux"] / m["apFluxErr"],
    )


def time_prediction(k, mot, t, group):
    """Post-review test. Use the documented local template time, not either image fit,
    to place both point sources on the difference stamp. Direct fits enter only
    the comparison checks and the secondary fixed-amplitude tests.
    """
    a = CASES[k]["alert"]
    ref = CASES[k]["template"]
    d = frame(k, "Difference")
    c = pixel(d, -vec(mot["offset"]))

    def forecast(definition):
        years = (a["mjdTai"] - ref["templateMjd" + definition]) / 365.25
        shift = vec(mot["pm"]) * years / 1000
        model = psf_delta(d, c, c, c - np.linalg.solve(d["cd"], shift))
        err = vec(t["shift"]) - shift
        return dict(
            years=years,
            vector=arr(shift),
            length=norm(shift),
            gap=arr(err),
            distance=norm(err),
            fit=model,
        )

    result = {name.lower(): forecast(name) for name in ["Min", "Mean", "Max"]}
    shift = vec(result["mean"]["vector"])
    gap = vec(result["mean"]["gap"])
    unit = shift / norm(shift)
    across = np.array([-unit[1], unit[0]])
    ctrl = vec(group["primary"]["vector"])
    sc = t["science"]
    te = t["template"]
    # Width for orientation only. No cross-image covariance, astrometric
    # calibration or motion-parameter error is represented by these errors.
    formal = np.hypot(vec(sc["unc"]), vec(te["unc"]))
    field = psf_delta(d, c, c, c - np.linalg.solve(d["cd"], shift + ctrl))
    projected = []
    for radius in (6, 8, 10):
        for bg in (-1, 0, 1):
            fit0 = psf_delta(d, c, c, c - np.linalg.solve(d["cd"], shift), radius, bg)
            p = fit0["combo"]
            extra = fit0["withOffset"]
            projected.append(
                dict(
                    radius=radius,
                    sky={-1: "zero", 0: "flat", 1: "plane"}[bg],
                    improvement=fit0["atStar"]["chi"] - fit0["motion"]["chi"],
                    fixedFlux=fit0["motion"]["amps"][0],
                    change=p["amps"][1],
                    error=p["err"][1],
                    extra=extra["amps"][2],
                    extraError=extra["err"][2],
                )
            )
    # After both numerical reviews, record sky alone and check whether the
    # shift still helps with amplitudes taken from the direct images.
    x, y, z, v, bg = design(d, c)
    old = c - np.linalg.solve(d["cd"], shift)
    pair = psfshape(d["psf"], c, x, y) - psfshape(d["psf"], old, x, y)
    fixed = {
        name: qr(bg, z - pair * t[name]["amplitude"], v)[3]
        for name in ["science", "template"]
    }
    result.update(
        skyOnly=qr(bg, z, v)[3],
        fixedAmplitudes=fixed,
        spanDays=ref["templateMjdMax"] - ref["templateMjdMin"],
        predictedSmear=norm(vec(mot["pm"]))
        / 1000
        * (ref["templateMjdMax"] - ref["templateMjdMin"])
        / 365.25,
        parallel=float(unit @ gap),
        transverse=float(across @ gap),
        shiftFormal=arr(formal),
        correctedShift=arr(vec(t["shift"]) - ctrl),
        afterMedian=norm(gap - ctrl),
        withMedian=field,
        variants=projected,
    )
    return result


def run(k):
    mot = rigid(k)
    roman = [roman_check(row, mot) for row in CASES[k]["roman"] if "prefix" in row]
    target = measure(k)
    if target["science"]["boundary"] or target["template"]["boundary"]:
        raise ValueError("Target position hit a bound")
    group = controls(k, target)
    return dict(
        timeTest=time_prediction(k, mot, target, group),
        trajectory=mot,
        roman=roman,
        target=target,
        checks=diagnostics(k, mot, target),
        controls=group,
    )


def compare(a, b, field="R19"):
    if isinstance(b, dict) and isinstance(a, dict) and a.keys() == b.keys():
        for k in b:
            compare(a[k], b[k], field + "." + k)
    elif isinstance(b, list) and isinstance(a, list) and len(a) == len(b):
        for i, (x, y) in enumerate(zip(a, b)):
            compare(x, y, f"{field}[{i}]")
    elif isinstance(a, float) and isinstance(b, float):
        if not math.isclose(a, b, rel_tol=2e-5, abs_tol=5e-6):
            raise ValueError(f"{field}: {a} vs {b}")
    elif a != b:
        raise ValueError("Mismatch at " + field)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write", action="store_true", help="replace the reference JSON"
    )
    args = parser.parse_args()
    rows = {k: run(k) for k in CASES}
    text = json.dumps(rows, allow_nan=False, indent=2, ensure_ascii=False) + "\n"
    if args.write:
        REFERENCE.write_text(text, encoding="utf-8", newline="\n")
    else:
        compare(rows, json.loads(REFERENCE.read_text(encoding="utf-8")))
    for k, row in rows.items():
        t = row["target"]
        d = t["difference"]["combo"]
        print(
            f"{k} | science {t['directSep']:.4f} arcsec | alert {t['alertSep']:.4f} arcsec | shift {t['size']:.4f} arcsec | change {d['amps'][1]:.1f} +/- {d['err'][1]:.1f} nJy | {len(row['controls']['sample'])} comparisons"
        )
    print(
        "Reference replaced."
        if args.write
        else "Verified both targets, all Roman centroids, alternative fits and comparison sources."
    )
