# Can the damaged observation tell us what to subtract?

Written on December 27 after the primary comparison and the 1,200-background stress test. This is an exploratory engineering follow-up, not an external registration. No new observations. The same 730 windows already contributed to the unmodified scan, but none has yet received a test signal. We will use all of them once per condition, split by sky section.

## Rationale

A line has a long direction and a short direction. Borrow the idea of estimating scan noise across similar samples in remote sensing. Estimate the line from the first image alone. Most of a short arc should be a small minority of the samples measured down a long straight line. A median cross-section should be less sensitive to it than a mean. This may avoid manufacturing a recurring object by copying the second image. It can also subtract real light and fail on gradients.

## Fixed comparison

Use the first-visit line mask from the main study. Fit its long axis geometrically. Compute a median cross-section along this axis on image one, remove a shoulder baseline and subtract the nonnegative estimated profile from image one. Use the same two-slot peak rule as before on the two images. Do not pass the injection location, track geometry or second image to the estimator. Use the raw method if the fit is unusable.

Use seed 27122026 + 703 + section index and the sorted scan order after excluding the two prior samples. Use a single B per scene and the same distance distributions as the stress test. Make a near version and a far version for each background, with a first-visit line. For each, run B on both dates, on the second date only, on the first date only, and on neither. Vary the line amplitude down its length by a linear gradient in alternating backgrounds. Compare raw, local mask, copied pixels and profile subtraction, scored within eight pixels. Save both hits and number of remaining proposals.

The target outcome is a higher near both-date hit count than raw without an increased near second-only match count, checked again on far lines and by region. Show the paired gains and losses even if a criterion fails. Inspect changes to no-target proposals and sensitivity to gradients. There are 730 paired backgrounds, not 5,840 independent trials. New observations would be required to validate a physical model of streaks.
