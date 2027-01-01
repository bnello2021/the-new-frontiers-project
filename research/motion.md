# R19 · Two alerts near moving sources

[Study and images](https://newfrontiersproject.org/motion) · [Findings](../public/data/motion.json) · [Review record](../public/data/motion-reviews.json) · [Next experiment W44](../public/packets/W44.json)

The current sources in the Rubin images lie close to earlier tracks. Subtracting images of a moving star can create a positive spot on one side and a negative spot on the other. We find that a shifted pair better describes both difference images than a single brightness change at the predicted star. We cannot establish the full physical cause, a new variable, a second source or a stellar classification from these two selected visits.

## What we followed

The first comparison after the initial Rubin import yielded two new, single-detection map matches in the January 1 morning edition. We selected those two by their recorded IDs, using a 2″ radius around the rounded catalog positions. Selection was based on an alert in the same data we later fitted. The corresponding source studies and motion candidates predate this follow-up.

| Field | Prior study | Rubin source and object ID | Visit | Detector | Observation in UTC |
|---|---|---|---|---|---|
| A · RF0584 | [B48, Roman J035529.39−492212.9](https://skydex.org/roman-euclid-edfs-faint-proper-motion-candidates) | `171418274422063216` | `2026123100101` | 94 | 2027-01-01 01:58:33.070 |
| B · RF0602 | [Roman J100000.94+023101.1](https://skydex.org/roman-j100000-023101-fast-white-dwarf-candidate) | `171418323276267615` | `2026123100465` | 92 | 2027-01-01 07:10:35.218 |

Both are r-band visits. We matched exact 64-bit identifiers and the times, sky coordinates and signed PSF fluxes in the ALeRCE and Fink records. Each broker yielded the same single detection per object. ALeRCE returned no forced rows for these IDs. This does not rule out other observations, objects, earlier versions or measurements without alerts. A date-filtered 5″ Fink cone missed both. A separate 15″ cone returned A but missed B. The direct [Fink sources lookup](https://doc.lsst.fink-broker.org/services/api/conesearch/) returned both by ID. The recorded query responses belong to this retrieval and may change.

The saved [December 31 evening](https://newfrontiersproject.org/api/today?view=edition&date=2026-12-31-pm) and [January 1 morning](https://newfrontiersproject.org/api/today?view=edition&date=2027-01-01-am) files predate the R19 watch. Their exact hashes and byte counts are in [inputs.json](../public/review/motion/inputs.json). Keep IDs as strings and validate the bytes before parsing. For chronological context, [DAILY.md](../DAILY.md) explains window boundaries and how to follow the two records.

## Offline replay

Use a separate Python 3.12 environment for this study. The numerical replay needs only NumPy and SciPy. It does not read the web, review replies or the editorial summary.

```sh
python -m pip install numpy==2.3.5 scipy==1.16.3
python research/motion.py
```

From a small packet, keep `research/motion.py` at that path and place `inputs.json`, `measurements.npz` and `checks.json` in `public/review/motion/` beside the research directory at the root. Check all four files against [W44](../public/packets/W44.json). The script verifies the input and array archive digests, checks the selection and compares every computed field with [the saved numerical results](../public/review/motion/checks.json). It reports an error on a missing, changed or out-of-tolerance value. Only `--write` replaces that reference. The default test allows small numerical differences from least-squares libraries.

The [1.64 MB archive](../public/review/motion/measurements.npz) contains numerical arrays only. Read with `numpy.load(path, allow_pickle=False)`. Input names and units are in the manifest. Names start with the RF ID, or an exact comparison source ID. Rubin uses `-Science`, `-Template` and `-Difference`. Roman prefixes are given by product in the manifest. Suffixes are `_data`, `_mask`, `_origin` and `_cd` plus Rubin `_var` and `_psf`. Image indexing is [y, x]. Positions are [x, y] from zero. Multiplying the offset from origin by the two-by-two matrix gives [east, north] arcseconds. Origins differ between the rounded Roman pin and the Rubin alert.

### Optional verification at the original archives

```sh
python -m pip install astropy==8.0.3 lz4==4.4.5
python research/motion_sources.py --download
```

This extra check reads 94,976,343 bytes of public FITS stamps and compressed MAST ranges, without storing full mosaics. The optional `--cache` mode reads a directory of raw responses named by SHA-256 instead. The check stops if a response or size changes. Public products can be reprocessed. It decodes and compares all 370 arrays using the stored source identifiers, transforms and ranges. We ran the comparison against our original cached archive responses. It does not re-query the source catalogs or verify MAST’s entire metadata tree.

## Astrometry and Roman coverage

* **A.** We used the [published Euclid, DECam and Roman combined motion](https://github.com/dexes-org/skydex/tree/91bc0ed179f51551cef7f4df91f49932625755c8/findings/code/roman-euclid-edfs-faint-proper-motion-candidates) of (−36.472, −62.947) mas/yr from the Roman position at 2026.76. We checked the original Euclid VIS entry at IRSA, MER object `-588724976493702194`. The published frame corrections and combined fit are prior work. The shorter Euclid-to-Roman solution tests sensitivity to that choice.
* **B.** We refitted the five [in-fit Hubble and Roman positions](https://github.com/dexes-org/skydex/tree/a99ead5dd3504ee83e70bcacec3a801b07157591/findings/code/roman-j100000-023101-fast-white-dwarf-candidate). A straight line on the east and north tangent axes, weighted by inverse variance with a 4 mas error floor, gives (+79.868, −70.968) mas/yr. Both older ACS F814W entries match the Hubble Source Catalog within the published coordinate precision. A second slope uses those two Hubble positions anchored at the final Roman position. Dropping the last epoch entirely changes the prediction by about 0.001″. We used the published December 8 position. Requests for all four December 8 F062 and F158 coadds returned HTTP 403 and contributed no image pixels.

The nearest-object checks use public Gaia DR3 and ALeRCE cones. Neither returned another match within 2″ of either pin at retrieval. The SIMBAD request did not complete. These checks cannot exclude a faint blend, a re-associated source or earlier work.

We read exact [Roman WFI commissioning](https://roman-docs.stsci.edu/roman-news-hub/roman-commissioning-datasets) Level 3 data and context windows, retaining eight 137 × 137 windows per field. Each band has two products on each of two dates. These coadds can share underlying data and contribute to the published prior. Repeated windows do not constitute independent confirmations. The mask is the supplied contributor bit field. Only finite covered pixels enter the four-pixel-radius circular Gaussian plus constant fit. Every fitted central region has coverage. The largest centroid-to-track distances were 0.011″ and 0.018″. This is a check for a compact source in the expected location. We did not derive a new color or light curve from these coadds.

The plate uses a per-band median with zero-context pixels removed. All ten panels show 4.4″ with north up and east left. Each Roman panel has an independent asinh stretch. Per field the science and reference share a linear display stretch. Difference colors represent ±75 nJy per pixel, with orange positive and blue negative. Display pixels use nearest-neighbor sampling. Pixels outside the rotated footprint do not establish a quality warning. The analysis uses native data.

## Two different tests on Rubin pixels

We parsed the [public alert cutouts](https://prompt-products.lsst.io/products/alerts/index.html) using the [Rubin packageAlerts convention](https://github.com/lsst/ap_association/blob/main/python/lsst/ap/association/packageAlerts.py). Each 30 × 30 FITS stamp supplies nJy values, variance, pixel masks and a sampled PSF. We subtracted one from FITS CRPIX and used the local pixel matrix to register the fields. We used inverse-variance weights and a local plane within eight pixels of the predicted star. The fits omit nonfinite pixels and nonpositive variances. The alternate mask test retains only mask values 0 and 32. That check drops 75 template pixels in A without reversing the result. The broker reported no dipole fit attempt. A false dipole flag therefore carries little information here.

1. **Measured centers.** We let the science and template PSFs move independently by up to two pixels per axis from prediction. Neither target hit a bound. We compared the difference image with a single PSF at the prediction, a single PSF at the alert and a signed pair at the two fitted centers. The pair and the single-source fits use one amplitude each plus the same sky terms. The pair borrows geometry from related pixels.
2. **Predicted centers.** After the first visual reviews we obtained `templateMjdMin`, `templateMjdMean` and `templateMjdMax` via Fink. [Rubin defines these times](https://sdm-schemas.lsst.io/ppdb.html) at the detection, with the mean weighted by template contributions. We used the pre-alert tracks to predict both centers, leaving the Rubin image centers out of the geometry. The template inputs to A span about 119 days, during which the linear track covers about 24 mas. B spans about 15 minutes on one night. We did not model individual visit colors, parallax or the exact coadd weights.

With PSFs S and T centered at the science and reference positions, the combined model is `sky + m(S − T) + Δ(S + T)/2`. The odd component represents displacement. Δ is the estimated net change under this model. The separate extra-source fit adds a third PSF at the already selected alert location. Its amplitude cannot be read as a fresh detection. Scores below are sums of squared residuals divided by pixel variances on the same pixels. Lower fits better. They have no calibrated probability interpretation in this analysis.

| Check | A · RF0584 | B · RF0602 |
|---|---:|---:|
| Weighted template date (UTC) | 2025-09-19 | 2025-05-24 |
| Predicted displacement east, north (mas) | −46.79, −80.75 | +128.41, −114.10 |
| Observed displacement east, north (mas) | −76.83, −65.86 | +132.43, −155.02 |
| Vector gap (mas) | 33.5 | 41.1 |
| Gap after subtracting comparison median (mas) | 29.5 | 23.2 |
| Background alone | 272.38 | 234.67 |
| Single PSF at predicted star | 268.49 | 225.15 |
| Single PSF at selected alert | 229.44 | 213.24 |
| Shift using measured centers | 214.97 | 195.74 |
| Shift using prior motion and template mean | 215.07 | 195.76 |
| Change with measured geometry (nJy) | +191 ± 153 | +297 ± 161 |
| Change with predicted geometry (nJy) | +182 ± 153 | +295 ± 160 |
| Extra source at alert with predicted geometry (nJy) | +564 ± 216 | +73 ± 240 |

The quoted errors are formal, conditional on model choice, centers and pixel variances. Spatial correlations, weighting, background, calibration, image selection and multiple looks are unaccounted for. In particular a 6.54 or 4.89 flux-to-error ratio in one positive lobe is not a net brightness change. Our locally fitted PSF amplitudes can differ from the broker flux due to centering, masks, weighting and background choices.

We varied the radius (6, 8 and 10 pixels), difference background (zero, constant, plane) and choice of science position (fitted or predicted). When the difference background was zero, the direct fits still had a constant sky. The shift had a lower score than a point at the star in all 18 choices per field and in all nine variants with both positions fixed by the earlier track. These fits share data. The extra-at-alert estimate in A varied between 1.89 and 3.27 formal errors in the 18 choices. The net change in B varied between 1.50 and 2.41. We retained the signs, annular aperture sums, score changes, mask checks, first-order gradient, Gaussian PSF check and rotated displacement controls in [checks.json](../public/review/motion/checks.json).

A noiseless PSF pair at the measured centers, set to the mean fitted direct brightness, projects +625 and +519 nJy onto our local alert-centered PSF. This constructed test illustrates how displacement can generate a positive alert at constant brightness. It uses observed inputs and is not a second observation. After the numerical reviews we added the background-only model and repeated the prediction using fixed science and template amplitudes. Those two fixed-amplitude models scored 215.26 and 218.29 in A and 196.43 and 201.33 in B.

## Checks on the same detectors

We selected comparison alerts after the first reviews but set [the rule](motion-comparisons.md) before inspecting those additional rows. In each 0.24° cone within two seconds of the alert, 45 rows included the target. After removing it, 32 and 31 were on other detectors. Two more in each field failed the flag, moving-object or stamp checks. Six more in B missed the direct-flux threshold. All ten remaining sources for A and five for B entered the comparison. They are other alerted sources with unknown motions.

For the direct estimates compute `(science amplitude − template amplitude − Δ) / template amplitude` using the measured-center model. The target results were +19.04% and +20.57%. Comparison medians were +20.00% and +19.25%. Every comparison had a positive discrepancy. Repeating the full comparison centered on each fitted science position gave +18.91% and +20.74% for the targets, with medians +20.00% and +19.21%. The agreement cautions against treating the direct differences as independent proof of brightening. It cannot explain the origin of that discrepancy or supply a photometric correction.

## Independent critiques and next checks

The [working plan](motion-plan.md) followed initial inspection of the alert rows and approximate peaks. This is exploratory work. The first two reviews used only an [anonymous plate](../public/review/motion/two-fields.png) and [rounded numbers](../public/review/motion/review-request.txt). A second pair of fresh sessions audited a [text-only packet](../public/review/motion/timing-request.txt). They did not receive each other’s answers. The second round included model outputs, so its numerical agreement checks arithmetic and interpretation only. We retained all four first complete responses. Gemini used Auto without a displayed revision. Reviewers were not independent sources of measurements.

Claude ranked A first in the second round. Gemini ranked B first. The larger raw gap belongs to B. After subtracting the comparison medians, B has the smaller residual both in mas and as a share of the predicted displacement. This is a diagnostic adjustment on a selected sample. A merits testing for a repeat at a position fixed before examining a later image, with the moving star fitted simultaneously. For B we would prioritize same-band calibrated photometry along the track against an independent reference night. Use non-alerted stars of similar color and brightness to estimate local registration and empirical scatter. Repeat across epochs before proposing a separate transient or intrinsic variability.

See [NOTICE](../NOTICE.md) for source credits and rights. The [2027-01-01 release](https://github.com/bnello2021/the-new-frontiers-project/tree/v1.13.0) keeps the exact files, supporting records and software together.
