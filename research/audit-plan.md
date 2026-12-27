# Four follow-up checks on public results

27 December 2026. Existing results and study design are known. These are retrospective checks of v1.3.0, commit `c848d99bdabf07a8f3b7e3ec5042ff4f35768912`. No fresh sky, new model calls, tuning or training. Check each input against its original packet. The questions and stopping rules are unchanged. All four brief IDs had no public issue claims at the start.

## W25 · Geometry of two accepted marks

Use the 99 blocks of the R13 CSV at all eight observed radii plus the reference. Recover the two center positions using the same spherical model convention as [isothermal.py](isothermal.py), with the equations written below. The coordinates and angle are rounded in the table. Check that one-to-one scoring at four pixels reproduces the reported outcomes. Keep both the with-galaxy and no-added-galaxy conditions for both methods, plus all three negative conditions for checking the scorer.

Along the unit vector at the stored angle, the centers are the origin shifted by offset plus radius, and by offset minus radius. Separation is twice the radius. With a four-pixel error allowed at each end, two proposed marks can be separated by any real distance from max(0, 2r − 8) to 2r + 8 before clipping. A maximum below the 11-pixel rule makes a correct pair impossible. A minimum at least 11 makes the rule irrelevant to any such pair. Otherwise some errors can fail. Exhaustively enumerate allowed **integer** positions in the two four-pixel disks, limited to coordinates 10 through 117 inclusive. Count feasible, partly limited and fully unconstrained scenes. Report the number of acceptable integer pairs retained as a geometry diagnostic only. Neither oversample nor reinterpret that fraction as a detection probability. Leave the rule unchanged.

## W27 · Conditional agreement of misses

Use only the 120 benchmark scenes in R06. Count each planted target once. Within each target count and first-date streak stratum, shuffle Gemini's entire response as a block and leave Claude fixed. This preserves counts of hits for A and B, both model totals and within-scene associations. Empty scenes contribute no targets but participate in shuffling. Process strata in increasing count, then streak order, and scenes in file order. Run 10,000 permutations with Python 3.12 `random.Random(27122026)` (Mersenne Twister) and `shuffle` on fresh lists. Report the mean, a central 95% range (inverse empirical CDF), the frequency at least as high as observed, and cross-check the expectation analytically from marginal misses. Report counts and a histogram. Do not add strata or infer how many real objects remain unseen.

## W17 · Repeated judgments

Keep only the eight unchanged control cases. Compare unordered sets of reported cells, detection of B, and alternative explanation in the two rounds. Distinguish moving a mark within the eight-pixel tolerance from changing a hit to a miss or vice versa. Reconstruct the B marks with the original grid convention. Keep both reviewers separate. Stop there.

## W23 · When the planted signal is removed

Use only the flagged conditions from R11. Match each qualifying method's marked positions to the two positions for that same method on the same sky with neither appearance of the artificial signal. Maximize the number of one-to-one matches within four pixels, breaking ties by the minimum summed squared distance of those matches and then the remaining assignments. Report both distances, including ones outside the cutoff. Keep self-comparisons separate. Group counts by method and first-date line. Mark reused sky and missing proposals. Stop at the selected mistakes. The sample cannot represent all backgrounds.
