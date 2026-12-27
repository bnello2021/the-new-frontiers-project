# A second look near a streak

## Analysis plan, December 27, 2026

Written during archive transfer, before looking at the new pixel samples. This is an internal plan. It has no external registration and does not establish priority. The seven-object study in the original kit was exploratory.

### Questions

* When a first pass marks a long bright line, would examining the rest of the field recover other structures that recur on a second observation?
* At the same limit of two proposed positions per image, does looking farther from the strongest response help? Does excluding a narrow line help on its own or in combination?
* What do independent vision models miss on a hidden mixture of real and modified images?

### Inputs

Use two F158 Level 3 products per skycell in sources.json. P1, P2 and P3 are in the focus and alignment field. C1 and C2 are in COSMOS. They are five sections of two sky fields. A visit may supply more than one section. Use only complete 128 by 128 windows on a nonoverlapping grid. Trim at least 100 pixels at skycell edges and retain each window only when both visits are finite and have positive robust scatter. Log omissions. Each pair contributes one scene. Avoid selecting by how interesting the pixels look.

### Untouched observations

Analyze all usable windows. Detect long, narrow, bright tracks in the first image. The flag describes image shape. It is not a confirmed detector defect. Count recurring peaks outside the mask under the same two-slot limit. A repeat has a peak in the second observation within three pixels. A displaced comparison gives a chance-alignment check. Also log the number of usable scenes that have two or more repeated structures. Verify a sample by eye. Repetition does not imply lensing, physical association or novelty.

### Controlled comparison

Take up to 120 windows per sky section using a fixed seed (27122026). Split them evenly into zero, one or two injected features. Balance an added straight track in visit one versus no added track within each group. Use the native backgrounds for both visits. Curved, blurred features are test shapes with known positions. They are not a physical lens population. Give every method the same input scene and two proposal slots. Hold C1 and C2 aside until the code for the other sections is fixed. Show their results separately.

1. Baseline uses the strongest two separated responses.
2. Change the second cue by looking beyond the immediate neighborhood of the first response.
3. Mask only a detected line and use the baseline rule.
4. Combine local masking and the separated second cue.
5. Check a matched but randomly directed second cue and an intentionally harsh rule that discards an entire flagged image. Neither rule is attributed to a real research team.

Primary comparison is combined minus baseline. Report distinct matches per 100 scenes and unmatched proposals per 100 scenes. Each match requires an assigned position within eight pixels of a target midpoint, one-to-one. Count no decisions as zero recoveries. Report B recovery on every B-containing scene. Break out masked and unmasked cases, cost on controls, displaced cues, and variability by region. Do not count a match as independent evidence of an astronomical discovery or a necessary improvement over a deployed pipeline. A control may already contain genuine sources.

### Vision review

Before inspecting the catalog labels or scores, select a balanced subset by allocation. Reviewers receive anonymous pixels on identical scales with no coordinates, descriptive filenames, previous opinions, scores or answer keys. Ask them to mark zero, one or two candidate arcs, describe alternatives, and identify any straight track. Test both raw review accuracy and agreement on real untouched scenes. Do not credit double marks on one target. Keep missed and failed cases distinct. If any model cannot complete a batch, identify exactly what was returned and compute head-to-head rates only on the common sample. Keep all raw, modified and simulated material distinct.

### Limits

The project measures a search procedure. It cannot establish reviewer psychology, real lens abundance, calibration, completeness, or a discovery. Viewing time and the practical cost of false positives require a separate human trial. Preserve adverse results and field-specific failures in the public work queue.

