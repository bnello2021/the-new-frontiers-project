# R20 · Does the sky estimate change either Rubin lead?

[Background test](https://newfrontiersproject.org/background) · [Original plan](background-plan.md) · [Numerical results](../public/review/background/checks.json) · [Supervised reviews](../public/data/background-reviews.json)

**RF0584 still merits a test at a fixed sky position. RF0602 still merits photometry along the moving star’s track. Neither result is secure.** We repeated the [W44 comparison](https://github.com/bnello2021/the-new-frontiers-project/blob/v1.13.0/public/packets/W44.md) on the original two r-band visits. The same data enter every row for a field. This adds no observations.

## Selection and geometry

RF0584, called A in the review, is source 171418274422063216 on visit 2026123100101. RF0602, called B, is source 171418323276267615 on visit 2026123100465. See [R19](motion.md) for observations, older positions, Roman data access, the measured and predicted shifts, comparison alerts, missing data and the original alert selection. The two direct centers come from R19’s fitted science and template images. R20 uses those centers throughout. Its joint baseline is the measured-center column of R19. The alternate geometry using a template mean date answers a separate question.

Within each field the earlier prediction defines the center of a disk of radius 8 pixels, inclusive. A separate annulus covers radii 9 inclusive to 12 exclusive. We used finite difference data with finite positive variance and masks 0 or 32. The disk and ring counts were 200 and 197 in A, 199 and 199 in B. All qualifying pixels entered all applicable fits. No aperture, pixel or fit was excluded. The three sky choices and two fields follow the [plan recorded before fitting](https://github.com/bnello2021/the-new-frontiers-project/blob/1ef7eddb99c2aa7faeed35e6253ed098057c8709/research/background-plan.md).

## Estimates

Write the difference model as sky + m(S − T) + D(S + T)/2, then add P times a point-spread function (PSF) at the selected alert. S and T are the unit PSFs at the two fitted direct positions. The odd coefficient m scales the displacement signature. D is the net brightness change assigned to the tracked star. P is a possible extra contribution at the positive peak. The same pixels selected that position. A change in D after adding P can come from overlapping profiles.

All entries are in nJy with conditional formal errors. Parentheses show signed changes relative to the joint plane and their paired errors. The [full file](../public/review/background/checks.json) includes fitted slopes, sky intercepts, displacement coefficients, all parameter covariances within each reported block, fit scores and pixel selection hashes.

| Field and sky | D without P | D with P | P |
|---|---:|---:|---:|
| A · joint plane | +191 ± 153 | −59 ± 186 | +528 ± 225 |
| A · ring constant | +109 ± 147 (−83 ± 101) | −129 ± 182 (−69 ± 52) | +384 ± 210 (−144 ± 122) |
| A · ring plane | +109 ± 147 (−82 ± 101) | −125 ± 183 (−66 ± 55) | +379 ± 212 (−149 ± 125) |
| B · joint plane | +297 ± 161 | +302 ± 207 | −11 ± 255 |
| B · ring constant | +398 ± 156 (+102 ± 104) | +334 ± 203 (+32 ± 54) | +103 ± 242 (+114 ± 129) |
| B · ring plane | +397 ± 157 (+101 ± 104) | +312 ± 204 (+10 ± 58) | +137 ± 244 (+148 ± 132) |

The printed values round independently. In A the extra amplitude drops about 28% from the joint to the ring plane. Its ratio to formal error falls from 2.35 to 1.79. In B the simple net change rises about 34% to 2.54 formal errors, then falls to 1.53 formal errors when P is allowed. The two shifts from baseline are only 1.19 and 0.97 paired errors. These data cannot select the correct sky model. Similar answers from the two ring fits do not demonstrate a uniform sky.

## How uncertainty travels

For inverse-variance weights W and source columns X, let A be the weighted least-squares map from disk pixels to coefficients. For the joint fit, append the plane columns before solving and retain the source rows of the map. For an external sky let B map ring data to sky coefficients, and let H evaluate the sky on the disk. The map from the concatenated disk and ring to source coefficients is [A, −AHB]. The joint fit has zero columns for the ring. A constant has both slopes fixed at zero.

If L is one of these maps and V is diagonal pixel variance, use L V Lᵀ. For a paired shift replace L by L − Ljoint. This includes the shared disk noise and the correlated effect of one uncertain sky estimate on every disk pixel. It assumes no correlations in the input pixels, fixed error estimates, perfect reference geometry and fixed PSFs. Image registration, template resampling, sky structure, parallax, peak selection and the earlier calibration discrepancy could change the answer. No conversion of a formal ratio to a discovery probability is warranted.

## Review and next observations

[Both first replies and the analyst notes](../public/data/background-reviews.json) accompany the [anonymous numerical prompt](../public/review/background/request.txt). Claude favored A for another observation. Gemini prioritized a held-out repeat without choosing a field. Both depend on our numerical summary. Gemini overlooked B’s two simple ring ratios above 2. Its inference about a flat ring also goes beyond the measurement. Selecting a peak and fitting overlapping profiles are distinct sources of uncertainty.

For A, fix the sky coordinates of the candidate extra source before opening an independent image. Predict the moving star without fitting the test exposure and fit both positions together. A sufficiently deep upper limit below the ring estimate would argue against a persistent second source at that level. A faded event would remain possible. For B, compare calibrated r-band flux at independently predicted positions on separate visits, ideally with a different reference night. Use unselected nearby stars to measure repeatability. A later non-detection alone cannot exclude a brief change.

## Reproduce without a network

Use Python 3.12, NumPy 2.3.5 and SciPy 1.16.3. From the repository root run the following commands.

```sh
python research/motion.py
python research/background.py
python research/check_background.py
```

The first command verifies R19. The second checks the four pinned W44 inputs and replays the six comparisons with weighted SVD maps. The last independently solves block estimating equations, checks pixel perturbation responses and compares the same quantities, using the original R19 centers and pixels. It adds no new sky choices. The default commands leave all references untouched. Only the explicit --write option replaces the numerical file for a reviewed update.
