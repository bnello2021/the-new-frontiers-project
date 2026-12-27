"""Reproduce W25, W27, W17 and W23 offline. See audit-plan.md and audit-inputs.json."""
from collections import Counter, defaultdict
from hashlib import sha256
from itertools import permutations
from math import ceil, floor, cos, sin, sqrt
from pathlib import Path
from random import Random
import argparse
import csv
import json

HERE = Path(__file__).resolve().parent
WEB = HERE.parent / "public"
DATA = WEB / "data"
REVIEWERS = ("claude", "gemini")


def read(name):
    return json.loads((DATA / (name + ".json")).read_text(encoding="utf-8"))


def d2(p, q):
    return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2


def centers(row):
    x, y, r, b, a = (float(row[k]) for k in ("x", "y", "radius", "offset", "angle"))
    return [(x + t * cos(a), y + t * sin(a)) for t in (b + r, b - r)]


def disk(x, y):
    return [(a, b) for a in range(max(10, ceil(x - 4)), min(117, floor(x + 4)) + 1)
            for b in range(max(10, ceil(y - 4)), min(117, floor(y + 4)) + 1)
            if d2((x, y), (a, b)) <= 16]


def geometry(rows):
    flags = Counter()
    keep = []
    radii = [float(t["radius"]) for t in rows]
    for t in rows:
        p, q = centers(t)
        assert abs(sqrt(d2(p, q)) - 2 * float(t["radius"])) < 1e-9
        left, right = disk(*p), disk(*q)
        pairs = len(left) * len(right)
        assert pairs
        allowed = sum(d2(a, b) >= 121 for a in left for b in right)
        keep.append(allowed / pairs)
        flags["impossible" if not allowed else "unrestricted" if allowed == pairs else "partial"] += 1
        flags["validPairs"] += allowed
        flags["totalPairs"] += pairs
    lo, hi = min(radii), max(radii)
    return {
        "blocks": len(rows), "radiusRange": [lo, hi],
        "separationRange": [round(2 * lo, 6), round(2 * hi, 6)],
        "continuousBounds": [round(max(0, 2 * lo - 8), 6), round(2 * hi + 8, 6)],
        **{k: flags[k] for k in ("impossible", "partial", "unrestricted", "validPairs", "totalPairs")},
        "minimumFraction": round(min(keep), 6),
        "fraction": round(flags["validPairs"] / flags["totalPairs"], 6),
    }


def spacing():
    groups = defaultdict(lambda: defaultdict(list))
    verified = 0
    with (DATA / "scale-test.csv").open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            truth = centers(row)
            for method in ("raw", "all"):
                marks = [tuple(map(int, u.split(","))) for u in row[method + "_xy"].split("|") if u]
                assert len(marks) == int(row[method + "_n"]) <= 2
                assert len(marks) < 2 or d2(*marks) >= 121
                hit = any(all(d2(a, b) <= 16 for a, b in zip(truth, order))
                          for order in permutations(marks, 2))
                assert int(hit) == int(row[method + "_strict"]), (row["id"], method)
                verified += 1
            groups[row["scale"]][row["condition"]].append(row)
    levels = []
    for label, conditions in groups.items():
        both = conditions["both"]
        assert len(set(t["id"] for t in both)) == len(both) == 99
        for rows in conditions.values():
            assert [(r["id"], centers(r)) for r in rows] == [(r["id"], centers(r)) for r in both]
        record = {"scale": label, **geometry(both)}
        for condition in ("both", "no_light"):
            sample = conditions[condition]
            record[condition] = {m: sum(int(t[m + "_strict"]) for t in sample) for m in ("raw", "all")}
            record[condition]["twoRaw"] = sum(int(t["raw_n"]) == 2 for t in sample)
            record[condition]["twoAll"] = sum(int(t["all_n"]) == 2 for t in sample)
        levels.append(record)
    assert len(levels) == 9 and verified == 8910
    return {"task": "W25", "study": "R15", "source": "/data/scale-test.csv",
            "minimumSpacing": 11, "tolerance": 4, "verifiedScores": verified,
            "pixelRange": [10, 117], "levels": levels,
            "rule": "Try every integer point within four pixels of each center on the allowed grid. Keep pairs at least eleven pixels apart.",
            "interpretation": "Geometric feasibility only. Actual peaks have unequal support. Changing the spacing needs a new test."}


def dependence():
    rows = [t for t in read("reviews") if t["group"] == "benchmark"]
    buckets = defaultdict(list)
    for r in rows:
        targets = set(r["truth"])
        assert len(targets) == r["kind"]
        flags = []
        for model in REVIEWERS:
            hits = set(r[model]["hits"])
            assert hits <= targets
            flags.append(frozenset(targets - hits))
        buckets[r["kind"], r["track"]].append(tuple(flags))
    assert len(buckets) == 6 and all(len(v) == 20 for v in buckets.values())
    counts = Counter()
    details, batches = [], []
    for (number, line), group in sorted(buckets.items()):
        left, right = zip(*group)
        batches.append((left, right))
        labels = "BA"[:number]
        targets = len(group) * number
        marginal = {k: [sum(k in a for a in side) for side in (left, right)] for k in labels}
        expected = sum(a * b / len(group) for a, b in marginal.values())
        observed = sum(len(a & b) for a, b in group)
        details.append({"targetsPerScene": number, "line": bool(line), "scenes": len(group),
                        "missesByLabel": marginal, "commonMisses": observed, "expected": round(expected, 5)})
        counts.update({"known": targets, "firstHits": targets - sum(map(len, left)),
                       "secondHits": targets - sum(map(len, right)), "actualUnseen": observed,
                       "shared": targets - sum(len(a | b) for a, b in group)})
    prior = read("reviewer-overlap")["all"][0]
    assert all(prior[k] == v for k, v in counts.items())
    rng = Random(27122026)
    samples = []
    for _ in range(10000):
        shared_misses = 0
        for left, right in batches:
            other = list(right)
            rng.shuffle(other)
            shared_misses += sum(len(a & b) for a, b in zip(left, other))
        samples.append(shared_misses)
    samples.sort()
    observed = counts["actualUnseen"]
    return {"task": "W27", "study": "R16", "source": "/data/reviews.json",
            "unit": "Each shuffle moves a whole Gemini scene within target count and first-date line status.",
            "columnOrder": list(REVIEWERS), "scenes": len(rows), "totals": dict(counts), "strata": details,
            "generator": "CPython 3.12 random.Random.shuffle, MT19937", "seed": 27122026,
            "permutations": len(samples), "mean": sum(samples) / len(samples),
            "analyticMean": round(sum(d["expected"] for d in details), 5),
            "interval": [samples[i - 1] for i in (250, 9750)],
            "atLeastObserved": sum(s >= observed for s in samples),
            "histogram": dict(sorted(Counter(samples).items())),
            "limits": "A conditional comparison, not a confidence interval. Sky, brightness within class, position, sheet and local clutter can still be shared."}


def matched_cell(result, target):
    found = []
    for cell in result["cells"]:
        center = ((ord(cell[0]) - 64.5) * 12.8 - .5, (int(cell[1]) + .5) * 12.8 - .5)
        if d2(center, target) <= 64:
            found.append((d2(center, target), cell))
    assert bool(found) == bool(result["B"])
    return min(found)[1] if found else None


def repeats():
    rows = [r for r in read("paired") if r["control"]]
    original = read("results")["companion"]
    observations = {}
    for reviewer in REVIEWERS:
        entries = []
        for row in rows:
            a, b = row["first"], row["second"]
            assert a["truth"] == b["truth"] and set(a["truth"]) == {"B"}
            left, right = a[reviewer], b[reviewer]
            first, second = [matched_cell(t, a["truth"]["B"]) for t in (left, right)]
            entries.append({
                "case": row["case"], "id": row["id"],
                "cells": [sorted(left["cells"]), sorted(right["cells"])],
                "matched": [first, second], "reasons": [left["reason"], right["reason"]],
                "cellSetChanges": set(left["cells"]) != set(right["cells"]),
                "hitFlips": bool(first) != bool(second),
                "reasonChanges": left["reason"] != right["reason"],
                "movedWithin": bool(first and second and first != second)})
        sums = {key: sum(r[key] for r in entries)
                for key in ("cellSetChanges", "hitFlips", "reasonChanges", "movedWithin")}
        for k in ("cellSetChanges", "hitFlips"):
            assert sums[k] == original[reviewer]["controls"][k]
        observations[reviewer] = {"n": len(entries), **sums, "rows": entries}
    assert len(rows) == 8
    return {"task": "W17", "source": "/data/paired.json", **observations,
            "limits": "Eight unchanged pairs on different sheets. Reasons and cells can change without changing hit status."}


def assignment(marks, other):
    assert len(marks) == 2 and len(other) <= 2
    def score(order):
        distances = [d2(marks[i], other[j]) if j is not None else None for i, j in enumerate(order)]
        close = [d for d in distances if d is not None and d <= 16]
        rank = (-len(close), sum(close), sum(x for x in distances if x is not None))
        return rank, order, distances
    options = permutations(list(range(len(other))) + [None] * (2 - len(other)))
    rank, order, distances = min(map(score, options), key=lambda r: r[0])
    return {"indices": list(order), "distances": [None if v is None else round(sqrt(v), 5) for v in distances],
            "stable": -rank[0]}


def controls():
    source = read("control-cases")
    members = []
    for r in source["flagged"]:
        for method in r["pairedBy"]:
            trigger = r["trigger"]
            positions = r["positions"]
            other = positions["neither"][method]
            first = positions[trigger][method]
            same = trigger == "neither"
            members.append({"id": r["id"], "method": method, "trigger": trigger,
                            "line": r["line"], "self": same, "marks": first, "neither": other,
                            "missing": 2 - len(other),
                            **({} if same else assignment(first, other))})
    skies = Counter(t["id"] for t in members)
    for t in members:
        t["reused"] = skies[t["id"]] > 1
    by = []
    for method in source["methods"]:
        for line in (False, True):
            use = [a for a in members if a["method"] == method and a["line"] == line and not a["self"]]
            by.append({"method": method, "line": line, "n": len(use),
                       "stable": [sum(t["stable"] == n for t in use) for n in (0, 1, 2)]})
    return {"task": "W23", "source": "/data/control-cases.json",
            "scenes": len(skies), "comparisons": len(members), "by": by, "rows": members,
            "stableOrder": [0, 1, 2], "indices": "Zero-based within neither, in trigger rank order. Null means no available partner.",
            "limits": "Only flagged mistakes. Several methods may reuse one sky. No population rates can be inferred."}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--write", action="store_true", help="Regenerate the four published evidence files.")
    args = p.parse_args()
    inputs = json.loads((HERE / "audit-inputs.json").read_text(encoding="utf-8"))
    for task, files in inputs.items():
        for name, digest in files.items():
            if sha256((HERE.parent / name).read_bytes()).hexdigest() != digest:
                raise ValueError(f"{task}: {name} differs from the v1.3.0 input")
    for name, run in [("spacing", spacing), ("conditional", dependence),
                      ("repeats", repeats), ("stability", controls)]:
        out = run()
        body = (json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n").encode()
        path = DATA / (name + ".json")
        if args.write:
            path.write_bytes(body)
        elif body != path.read_bytes():
            raise ValueError(f"{path.name} differs")
        print(out["task"], path.name, len(body), sha256(body).hexdigest())


if __name__ == "__main__":
    main()
