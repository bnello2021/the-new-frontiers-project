# Notes on experimental choices

During the P1 preflight the primary method recovered 65 planted features and the baseline recovered 73 on the same 120 scenes. No settings of those methods were changed. No C1 or C2 pixels had been inspected or scored.

Two exploratory comparisons were added after seeing P1. One replaces potentially obstructed pixels in the first visit with second-visit values in noise units before scoring. It reuses evidence so must never be considered independent confirmation. The other chooses a random candidate beyond the same separation, with the same slot count as the combined method. This checks whether the geometric sham condition in the plan suffered simply from having no plausible object around a random spot.

Review allocation is four cases per skycell per target count per track condition, choosing the first four in the seeded random draw. This gives 120 scenes including 20 fully untouched controls. For a separate agreement check on actual observations we will use original, unaltered views of another six to twelve cases per skycell, disjoint from the first set. The names and labels in the release are revealed after review. No negative sky truth is assumed.

