# W37 · Predict the streak across a hidden center

December 28, 2026 UTC. This is a new, exploratory follow-up after the first two reviews and R18 measurements were known. Those reviews suggested treating the diagonal background. The choices below are fixed before running the follow-up. This is a sensitivity test of one model of the background. It cannot identify an object or measure intrinsic variability.

## Scope and question

Use the 10 NumPy files under [W37](../public/packets/W37.json) and the frozen R18 positions from [the data](../public/data/revisit.json) at release [v1.7.0](https://github.com/bnello2021/the-new-frontiers-project/tree/v1.7.0). Check all hashes first. Study only K, R and comparison positions C1, C2 and C3 on October 7, 14 and 29 and November 6, 2026. Preserve initial coordinates. Use the R18 display orientation, right and down positive, in pixels.

The primary question is how much the change in R's radius-three aperture sum between October 29 and November 6 depends on modeling an extended straight feature. Report the two contrasts and their signed difference, plus shifts of the centroid for each of the 20 measurements. Include every failed fit and every comparison position. Do not select a different line model, patch size, visit, point template or background rule after looking at the results.

## Continuation test

Imagine a break in a line on a map. A stripe measured far away must approach the missing interval on **both** sides before we extrapolate it through the gap. This rejects some compact neighbors that would otherwise steer the fit. It can also reject a true curved or interrupted band.

* Use a 29 × 29 window and Euclidean radius r from the fixed center. Reserve r ≤ 5 for measuring the central feature. Neither selection nor validation can read those values.
* Baseline A uses the original sky estimate, the median at 7 ≤ r ≤ 11. Candidate B has a Gaussian cross section perpendicular to a straight line. Use axial angles 0, 2, …, 178 degrees from positive x toward positive y, signed normal offsets −5 through +5 in integer steps, and widths σ of 1, 2 or 3 pixels. Do not fit a slope or a bend. The normal is (−sin θ, cos θ). The two halves have negative and nonnegative projection along the line.
* Use only 9 < r ≤ 14 to choose the line. Standardize intensities by their median and 1.4826 times median absolute deviation in this annulus, clipped to ±4. For each candidate and each half, subtract that half's mean from the unit-height line template and normalize to Euclidean norm one. Score by the smaller of the two inner products with the standardized data. Take the highest score, with ties decided by the first combination in angle, offset, width order.
* Estimate the background as the training median at perpendicular distance ≥ 2.5σ. On each half estimate the height as the median of (value minus background) divided by the line template within 1σ. Use the smaller height. Both heights and the score must be positive. Require at least five pixels in each height estimate and in the background.
* Test that prediction on the unused annulus 5 < r ≤ 9 within 1.5σ of the stripe. Require at least five test pixels per half. On **each** side the median absolute residual using the predicted stripe plus training background must be smaller than using the training median alone. No second choice if the first fails. No adjustment on failure. For accepted fits subtract the predicted stripe and recompute the original sky median on the corrected pixels.
* Report the candidate even if rejected. A failed prediction is inconclusive about contamination, not evidence for an isolated source.

## Diagnostics and controls

For A and B measure the signed aperture sum at r ≤ 3, the centroid of positive residual light in that fixed disk and a fixed-location Gaussian template coefficient. The Gaussian has σ of 1.25 pixels, normalized to sum to one within r ≤ 5. Its coefficient is the ordinary least squares projection, without a positivity constraint or recentering. Report root mean squared residuals from the template within r ≤ 5. Do not report a centroid when the positive weights sum to zero. The kernel is a diagnostic approximation to a compact image. No instrument point spread function, exposure masks or calibrated flux errors are supplied.

Apply the full two-treatment procedure on the nearby grid x,y = 14, 26, …, 110 in the same 128 × 128 image. Exclude centers less than 28 pixels from the study position. Report the number of usable and accepted grid fits plus the median and 1.4826 times median absolute deviation of signed sums and template coefficients for each treatment. These samples may overlap and contain other sources. This scatter describes local structure. It cannot be treated as an independent standard error.

Verify with generated inputs that changing only the central disk cannot change the line prediction, that a continuous stripe can pass, that a blank window is handled, and that accepted or rejected treatment preserves a known added compact signal confined to the hidden disk. Keep these implementation checks separate from the 20 astronomical measurements. Stop with this report and document unresolved cases.
