# Reproduce the experiments

The original measured data are public F158 science arrays from Roman Wide Field Instrument Level 3 products. The added features are simple diagnostic shapes or idealized models. A successful match is a localization in a controlled test. We have no ground truth for unknown objects on the native sky.

## Motion and brightness at two Rubin alerts

[R20](background.md) tests three background estimates at two selected Rubin positions with the original data and two independent numerical reviews. The [review queue](lead-packets.md) covers twice-daily preparation, a bounded first measurement, manual comparison and the W45 check for later r-band visits.

[R19](motion.md) adds F062 and F158 Roman images, Rubin alert pixels, prior positions, template dates and 15 comparisons. Use its own small Python environment and [offline replay](motion.py). The independent Claude and Gemini readings are in [motion-reviews.json](../public/data/motion-reviews.json).

## Revisit the two Roman positions

For a blind review, stop here and use [only W38](../public/packets/W38.json). Everyone else can inspect [the plan](revisit-plan.md), [input descriptions](revisit-inputs.json), [earlier coverage and exclusions](../public/data/revisit-trials.json), [first responses](reviews/positions.json) and [measurement table](../public/data/revisit.json).

From the repository root with the Python dependencies in `research/requirements.txt`, run `python research/revisit.py`. It checks original and additional cutouts, remeasures the four epochs, checks the anonymous PNG and prompt, converts the shuffled responses to chronological order and compares its JSON with the published values. This path uses checked-in arrays and never calls a model or an archive.

Only for missing October 29 and November 6 pairs, `python research/revisit.py --download` requests about 16.85 MB of compressed byte ranges from MAST. The tool checks source hashes. Keep the committed PNG for byte identity across font and rendering platforms. Use `--write` only to regenerate the derived JSON. Distinguish missing pixels from a failed peak match. A comparison position can itself vary. These five positions cannot establish a population rate or confirm a variable source.

## Test how much a diagonal band affects the measurement

The [W37 plan](streak-plan.md) and [first implementation](https://github.com/bnello2021/the-new-frontiers-project/commit/fac927df9ecd9fcbc0838b21aebbf1eb3eccfcca) precede the measurement. The first replay stopped at an assertion that wrongly required the entire neighborhood to stay unchanged when the central prediction failed. The [correction](https://github.com/bnello2021/the-new-frontiers-project/commit/04b7eb2) limits that equality check to the central measurements. Each grid window has its own fit. No line parameters or acceptance rules changed.

Run `python research/streak.py --synthetic-only` first. Then `python research/streak.py` verifies all 11 hashes in [the pinned list](audit-inputs.json), refits every window and compares with [the published numerical evidence](../public/data/streak.json). The replay requires NumPy, no network and no model subscription. Regenerate the JSON only with `--write`. The mask key and fitted geometry are stored per candidate. A failed fit leaves the central values untouched. The scatter of nearby windows can still change.

Eleven of 13 accepted W37 stripes reached the maximum allowed width. A stable orientation or a better fit does not identify a detector artifact. The 64% change at R is a limit of the stripe grid, which clips offsets at 5 pixels and width at 3 pixels. It is not a share of the light.

## Repeat the additional checks

From the repository root, run `python research/visit_order.py` for the order comparison. It verifies the sample and row-file hashes in [sections.json](../public/data/sections.json), reads the 600 paired windows and checks every forward count against its original measurement. [Results by section](../public/data/visit-order.json) include the raw, masked and selected counts in each direction.

Run `python research/repeat_check.py` for the [nine K and R measurements](../public/data/r18-followup.json). The [input list](../public/data/r18-inputs.json) gives the product name, archive link, observing window, file size and SHA-256. The only new arrays are `public/cutouts/r18-additional.npy` (five K/R pairs) and `r18-context.npy` (six input bit planes for five coadds). The latter preserves both words of the October 7 bit mask. The context cutouts are already in display order. Input bit 0 is the first file. See [Roman resampling](https://roman-pipeline.readthedocs.io/en/latest/roman/resample/main.html). Exposure counts differ within some background rings. We retain that detail in the JSON.

We kept the November 6 comparison positions fixed and checked the five additional products against October 7. We had seen these products before this test. Each product contributes one difference. The reference is a measurement and several comparisons share pixels. This is a sensitivity check. It cannot establish the physical cause of a band or calibrate a change in brightness.

## Measure the band and comparison regions near R

This check was added after an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28. At R, a compact peak and light from a nearby band can coexist. Nearby comparison regions reproduce most of the measured rise from October 29 to November 6. A real brightening is not excluded. The strongest lines pass near Gaia DR3 1652299521073043456, about 9.7 arcsec from R. Our own Gaia DR4 searches used a 5 arcsec radius and did not reach that star.

Run `python research/star_check.py --synthetic-only` first. Then `python research/star_check.py` verifies three pinned hashes from [the W37 list](audit-inputs.json) and the hash of [the source table](sources.json). It projects the five published positions about the coadd reference point with a gnomonic projection and fits an affine map to coadd pixels. The fit leaves about 0.0001 pixels at 0.0550 arcsec per pixel. It moves three Gaia DR3 stars by their proper motions from epoch 2016.0 to each observation date, finds the brightest straight band on each date and measures seven comparison apertures along the November 6 band with the three-pixel aperture and 7 to 11 pixel annulus used for R. It compares the result with [the published check](../public/data/star-check.json). The replay requires NumPy and no network. It takes a minute or two. Regenerate the JSON only with `--write`. The catalog rows are recorded in the script as returned on 2026-12-28. The script does not query Gaia.

The four bands pass within about 0.4 arcsec of the star, inside a tolerance of 0.5 arcsec set after the misses were computed. In review, changing the search step and origin shifted the misses by up to about 0.4 arcsec. They miss the two other stars brighter than G 15 in the field by more than 140 pixels. The controls extrapolate to +1.35 with a line-fit error of about 0.11 (+1.22 without the nearest control) against +1.385 observed. K’s four sums are consistent with a constant source given the published local scatter (chi-square about 5.0 for 3 degrees of freedom). That scatter is descriptive, not a calibrated uncertainty.

The strongest lines in the full windows miss R by 92.8, 102.6, 100.8 and 3.65 pixels in date order. A separate search restricted to 12 pixels from R finds lines 6.27 and 6.29 pixels away on October 14 and 29 and the same line on November 6. The restricted search always returns a maximum, even in noise.

Five of six adjacent pairs of comparison apertures share pixels. The nearest background ring includes 20 of the 29 pixels at R. Omitting each comparison in turn gives +1.216 to +1.425. The line-fit error measures scatter and excludes correlations and model choice. The cause of the band is unconfirmed. A diffraction spike is one possibility. The control design was chosen after seeing the images. There is no calibrated bound on an intrinsic change.

## Predict a fourth date from three others

The [W41 plan](transfer-plan.md) records the eight comparisons and the [evidence](../public/data/transfer.json) includes the rejected October 7 prediction at R. Both that date and its rejected fit count in the denominator. The selection is exploratory and the training visits overlap. Use the same NumPy environment as W37.

```sh
python research/stripe_transfer.py --synthetic-only
python research/stripe_transfer.py
node --test tests/transfer.test.mjs
```

The Python replay verifies the plan and twelve input hashes before recomputing the results. The JavaScript replay decodes the stored arrays independently and starts from W37’s outer-ring choices. Both compare on identical held-out validation pixels within each fold. After comparing the pixel losses, examine the central sums. [W42](../public/packets/W42.json) proposes a paired control on copies with a known synthetic change.

## Measure signal loss on eight paired cutouts

The [R17 plan](throughput-plan.md) adapts a calibration idea from direct exoplanet imaging to the galaxy fits. To reproduce the eight positions and the diagnostic images after installing the pinned requirements, run `python research/throughput.py`. There is no network access. It verifies each saved cutout against the R12 manifest and compares the new results and diagnostic PNGs byte for byte with the published files. Only eight unmodified NumPy pairs, about 1.05 MB, are needed as pixel inputs for this part.

If the verified C30 and C31 strip files are available, add `--archive YOUR_CACHE` to reproduce all 64 comparison placements. For output in a new location, add `--dest OUTPUT_FOLDER`. The [catalog rows](../public/data/response.csv) contain 384 visit, angle and amplitude combinations. The [other rows](../public/data/response-comparisons.csv) contain 3,072 combinations at 56 distinct peaks. Each row includes both signs. An empty movement measurement means a center was unavailable at one or both steps.

The [interactive display](https://newfrontiersproject.org/experiments#response) uses the amplitude 3 probe at 0 degrees, scaled identically across the three signed panels with asinh(value / 0.19) divided by asinh(3 / 0.19) and clipped to ±1. The sky panel has its own grayscale stretch. Cropping for display changes no scores. The largest radius supplied 66% of the summed gain in the original eight positions. We checked that sensitivity after viewing the results.

## Four checks with no new downloads

Use `python research/audits.py` (Python 3.12 standard library) to recompute [W25](../public/data/spacing.json), [W27](../public/data/conditional.json), [W17](../public/data/repeats.json) and [W23](../public/data/stability.json). The script verifies the [original input hashes](audit-inputs.json), then compares every output byte to the published result. Use `--write` only to regenerate outputs. See the [plan](audit-plan.md). Each of the four packets remains open for replication with an example linked separately.

For R16 use `node tools/exact.mjs` (Node 24.2+) to check the published [exact distribution](../public/data/conditional-exact.json). We added this numerical check after seeing the 10,000 shuffles. It counts schedules within the original six strata. Each step assigns a whole remaining Gemini response to the next fixed Claude response. Responses with identical miss patterns share a state. An assignment receives the multiplicity of the still available responses of that type. Convolution combines strata. Every stratum sums to 20 factorial, including those with zero targets. No random draws enter this calculation. The same response table and conditional assumptions apply to both calculations.

The R06, R14 and R16 counts depend on the scoring rule. Use `python research/scoring_check.py` (standard library only) to re-score [the recorded answers](../public/data/reviews.json) at 8, 9.06, 10 and 12.8 pixels and compare with [the published check](../public/data/scoring-sensitivity.json). This check was added after an automated adversarial review commissioned by the project (AI reviewers; unpublished), 2026-12-28. Reviewers answered in 12.8-pixel grid cells and a cell was scored at 8 pixels from its center. Claude and Gemini score 88 and 28 under that rule and 93 and 55 at one cell width. The wider radii were chosen after the fact and credit more chance matches. One planted target is 8.66 pixels from the nearest cell center and cannot be hit. The script also reads the exact tail for one shared miss fewer, 3.7% against 0.764%. At eight pixels the exact tail is 3.42% when we also group by sky field and 4.28% when we group by section. At 12.8 pixels, the original grouping gives 18.57% for 19 shared misses. These checks use the same answers and cannot measure completeness on the sky. Regenerate the JSON only with `--write`.

## Choose a scale

| Scope | Input | What it supports |
| --- | --- | --- |
| Check an aggregate | [Original counts](../public/data/results.json) and [foreground tests](../public/data/foreground.json) | Comparisons and denominators |
| One observed pair | [Metadata and NPY](https://newfrontiersproject.org/api/case?id=P1-3428-1234) | Pixel values, visits and screen positions |
| One region | One `samples/*.npy` and its JSON, about 15.7 MB | 120 observations in pairs and controlled recovery |
| Five regions | Five arrays, about 78.6 MB | Main study, panel construction, paired scenes, training and primary test |
| R00–R10 | 454,764,240 bytes of verified Roman ranges plus a 131,462-byte external table | All rows, one-date controls, native flags, external comparison and lens test |
| R11–R13 | Another 84,215,600 bytes and the same COWLS table | Four foreground fits including unchanged images, nine observed positions and 99 matched scale blocks |
| Combined replay | 538,979,840 bytes of archive ranges plus one catalog file | Use the same cache for every step |

The [manifest](../public/data/sections.json) gives the size and SHA-256 for each section and the input filenames. The 95 flagged windows also have [individual arrays](../public/data/pixels.json). Use `np.load(path, allow_pickle=False)`. Single pairs have shape `(2,128,128)`. Section arrays have shape `(120,2,128,128)`. The first axis after the sample index is the visit. Array coordinates start at the lowest coadd row. For a display flip the row axis, as in `pair[:, ::-1, :]`. Each section’s JSON gives zero-based coadd origins, center positions and injection seeds. The NPY files are native values before any additions. PNGs are illustrative noise-normalized displays.

The initial P and C labels identify five sections within two sky fields. The later C3 observations come from the same two visits as C1 and C2. The six sections are not independent surveys. P1 through P3 are from program 1084, C1 and C2 from program 1049. Several sections share the same visit. Source UTC times, archive offsets, scale and tangent points are in [sources.json](sources.json). The sky coordinates use the unrotated reference TAN transform. Use the complete archive WCS, exposure context, weights and calibration metadata for precision work. The narrow data slices omit those extra arrays.

## Reproduction commands

Use Python 3.12. The recorded environment uses the pinned NumPy, OpenCV, LZ4 and Pillow in [requirements.txt](requirements.txt). Run from the repository root. Keep virtual environments outside the repo or in an ignored folder.

```sh
python -m pip install -r research/requirements.txt
python research/recheck.py
```

The default run works offline. It rebuilds the primary measurements, blind and matched sheets and the R08 fit and evaluation, then compares against the release. It uses a temporary folder. Floating-point arithmetic, JPEG rendering and Hough candidate ordering can differ between platforms. If hashes differ, compare counts and positions before interpreting the difference.

To rebuild one section beside the released files, run `python research/study.py --tiles C1 --out recheck`. For the full replay use a scratch directory with room for the cutouts. The downloader is off by default. This explicit command fetches missing ranges only. It refuses a whole-file response or a mismatched version.

```sh
python research/archive.py .cache/roman --download
python research/recheck.py --archive .cache/roman
```

For the additional R09 cross-check, obtain [catalogue.csv](https://github.com/Jammy2211/COWLS_COSMOS_Web_Lens_Survey/blob/main/catalogue.csv). The release blob is `9adb3d9b19944312610538036d0e17f6bcfe170b`. If the branch has moved, [GitHub’s blob endpoint](https://api.github.com/repos/Jammy2211/COWLS_COSMOS_Web_Lens_Survey/git/blobs/9adb3d9b19944312610538036d0e17f6bcfe170b) serves the pinned version. Use the raw media type. SHA-256 must equal `bede855693aeac7a6b4ef4cec23240f78f96d2d2055b57a4533aa92e9cb928d3`.

```sh
python research/recheck.py --archive .cache/roman --cowls .cache/catalogue.csv
```

The new C3 strip has its own [two source records](sector-sources.json). For C3 alone, download the pinned COWLS table above and run the next two commands. They read the frozen ranker and do not require any older strips.

```sh
python research/sectors.py .cache/roman .cache/catalogue.csv .cache/c3 --download --example-dir .cache/figures
python research/scale.py .cache/roman .cache/catalogue.csv .cache/c3 --example-dir .cache/figures
```

For a complete verification with the original ten strips and both C3 strips already cached, use the following command. The released run matched 421 outputs including images, machine-readable tables and control conditions. The comparison ignores platform-specific text line endings.

```sh
python research/recheck.py --archive .cache/roman --cowls .cache/catalogue.csv --sectors
```

Avoid repeating the large download. A completed range cache can be reused for as many replays as needed. Every measurement stage reads local inputs. The only network path in the research code is the explicit archive download.

## Matching and interpretation

All proposal positions are zero-based x right, y down in the displayed 128 × 128 window. Grid cells A–J and 0–9 use centers at `(index + 0.5) × 12.8 − 0.5`. R13 uses four coadd pixels (0.055 arcsec; the detector pixel is 0.11) as its primary tolerance. The earlier controlled match radius is eight coadd pixels and each planted target can earn at most one match. Observational recurrence in R01 uses three coadd pixels. It counts first-visit peaks found again in the second visit. The two visits differ in depth. In a separate check of 600 saved pairs, 563 of 1,080 raw peaks matched forward and 563 of 689 matched in reverse. After selection the counts were 474 of 672 and 480 of 545. The R09 distance band has a separate definition. A mark not assigned to an injection may correspond to a genuine sky source.

| Run | What to inspect |
| --- | --- |
| R00 | The [initial kit](../public/archive/Roman-research-kit.zip) includes its own README, comparisons and credits. |
| R01–R02 | [Study plan](plan.md), [deviations](deviations.md), `scenes.py`, `detector.py`, `signals.py` and `study.py`. The five native CSVs include the displaced controls. |
| R03 | [Stress plan](followup-plan.md) and `stress.py`. One target location has four variants. Treat the rows as paired measurements. |
| R04 | [Profile plan](profile-plan.md) and `profile_test.py`. Each of 730 remaining backgrounds receives both near and far placements. |
| R05 | [Observed-line plan](natural-plan.md) and `natural.py`. Reuses 95 original flags. Three masks do not have an eligible interior placement. |
| R06 | `panels.py`, the [review method](reviews/README.md) and [JS scorer](../public/review/score.mjs). The 60 untouched pairs supply no negative sky labels. `scoring_check.py` re-scores the recorded answers at four match radii. |
| R07 | [Matched design](paired-plan.md) and `paired.py`. Two new contexts for each of 40 reused backgrounds and eight unchanged controls. |
| R08 | [Ranker plan](rank-plan.md), `rank.py`, `transfer.py` and [frozen weights](results/rank-model.json). Both methods reuse the original candidate list. R08 training excludes all COSMOS windows. |
| R09 | [External check](external-plan.md), `external.py` and [one observed position](results/external.json). The image center is selected with the catalog, so this is a targeted demonstration. |
| R10 | [Lens plan](external-plan.md), `isothermal.py` and the [five-variant output](results/isothermal.csv). Pair means both expected centers matched. Only the two-date signal rows count toward recovery. |
| R11 | [Two-sector plan](sector-plan.md), `sector_fit.py`, `sectors.py` and [the 2,000 rows](results/sector-test.csv). The sector idea failed its negative control. The all-angle alternative was selected after this comparison. |
| R12 | The [targeted table](results/sector-catalog.json) includes nine usable centers, eight with measured radii. A center was excluded due to edge or coverage. The comparison set reuses some positions. A band match cannot establish a lens. |
| R13 | [Matched scale plan](scale-plan.md), `scale.py`, [4,455 rows](results/scale-test.csv) and [paired statistics](results/scale.json). Use the 99 backgrounds as the units for resampling. |
| R14 | [Shared misses](../tools/overlap.mjs) compares a simple two-list estimate with [known planted hits](../public/data/reviewer-overlap.json). Run `npm run research`. The authors did this after seeing R06. No additional image scoring. |

A fit uses the 360 selected P windows. Run `python research/rank.py fit recheck`, then `python research/rank.py test recheck`. The script publishes plain logistic weights. Record the input, software versions, original thresholds, expected download and controls if applying them elsewhere. The output logit is a proposal ranking score, with no calibration as a probability of lensing.

The chronological plan commits document internal choices. They are not an external preregistration. COSMOS baseline performance was known before the ranker study. Later studies reuse fields. Counts cannot be pooled as independent experiments or converted to actual sky discovery rates.
