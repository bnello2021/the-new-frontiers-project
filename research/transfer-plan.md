# W41 · Does a stripe predict another visit?

This exploratory plan follows the public R18 and W37 results. The images and the W37 decisions have already been seen. The test holds measurements out of a calculation. It is neither a new blind observation nor a search for objects.

## Frozen inputs and stopping rule

Use [the W41 packet at v1.8.0](https://github.com/bnello2021/the-new-frontiers-project/blob/v1.8.0/public/packets/W41.json), SHA-256 `b029e71c26bf202f0d9e832760934082c889f711e40cfcb8a51259fbf9dd4550`. The 12 hashes in [audit-inputs.json](audit-inputs.json) include the W37 evidence, fixed R18 positions and the ten existing arrays. Verify all hashes. Only R and comparison C3 enter this analysis. Use the W37 coordinates, windows, display orientation and radii. The W37 source file `research/streak.py` at that tag has SHA-256 `740735b42cba4213e57425b5c576b609fa89637402380494a9ed5b42d86f281c`.

Stop after eight held-out predictions, four per position in chronological order (October 7, 14 and 29, then November 6, 2026). No substitute position, additional mask, radius search, model selection by date or new sky downloads. Record all failures. A replay of the same eight predictions is allowed for verification. Use only synthetic arrays to test the implementation.

## One shape from three other dates

1. Use each training date's W37 winning angle, signed offset and width from its outer annulus, regardless of the subsequent accept or reject decision. A training date with no candidate makes that prediction unavailable. Never include the held-out date in the choice of shape.
2. Choose the observed angle that minimizes summed axial distance to the three angles. For angles in [0,180), the distance in degrees is the smaller of the absolute difference and 180 minus that difference. Resolve ties by earliest training date. Change the sign of an offset when its angle differs from the chosen angle by more than 90 degrees, to align its normal. Take the median aligned offset and median width. Record width 1 or 3 and absolute offset 5 as grid boundaries. The angle is periodic.
3. On the withheld date, use only 9 < r ≤ 14 for the height and sky. Use the W37 median sky at least 2.5 widths from the stripe. On each half within one width estimate the median of (pixel minus sky) divided by the unit template. Use the smaller height. Require at least five pixels for sky and for each height, and a positive height. The shape was fixed elsewhere, so do not select a winner again or require a search score for this prediction.

## One validation mask per fold

Use the frozen shape from the other dates for all three methods. Validate on 5 < r ≤ 9 within 1.5 widths of that shape, splitting along it into negative and nonnegative projections. As in W37, treat projections within 1e-10 of zero as nonnegative. Require five pixels per half. Hold the central disk r ≤ 5 out of prediction and validation.

On **each identical set of validation pixels**, compare the median absolute residual of three predictions in native array units.

* A constant equal to the held-out training median.
* The stripe chosen on the other three dates, with height and background estimated on the held-out training annulus.
* W37's candidate chosen on this date's own training annulus, with its own training background and height. Score the candidate before applying the W37 validation decision. If it lacks support, positive search score or positive height, use the constant and record why. Report W37's actual gated decision separately. Its original validation mask may differ.

The primary outcome is the number of held-out dates per position on which the transferred stripe strictly improves over the constant **on both sides**. Count all four attempts. Also report the mean of the two half losses per method on each date and how often the transferred prediction has smaller mean loss than the same-date candidate. An unsupported or nonpositive transferred prediction receives no win and leaves the baseline in place. Show available losses and the reason for every rejection.

## Center and interpretation

Only after freezing validation decisions, measure the W37 radius-three sum above the median sky at 7 ≤ r ≤ 11. Subtract the transferred stripe only where it passed both halves, then re-estimate the sky with the same rule. Report original, W37 and transferred sums, their changes from the original, and November 6 minus October 29 under all three procedures at both positions. Use unrounded losses for decisions. Check that synthetic center changes leave the predicted geometry, height and losses unchanged. Check angular wraparound, sign reversal, constant backgrounds and a known crossing line.

The four folds reuse visits. Report counts and measurement sensitivity without a significance test. Predictable structure could be real sky light or a repeatable instrumental pattern. Compare independent exposures at different detector angles and offsets, with masks, astrometry and a calibrated compact-source model, before interpreting a change in a source.
