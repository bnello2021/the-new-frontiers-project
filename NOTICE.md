# Data and attribution

The New Frontiers Project is independent of NASA, STScI, Caltech/IPAC, ESA, the referenced teams, the data providers and the model providers.

## Reuse

* Original software is available under the [MIT license](LICENSE). Original editorial text and study descriptions are offered under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). Credit The New Frontiers Project contributors, link to the relevant revision and identify your changes.
* Publication titles, bibliographic metadata, third-party observations, source tables, model outputs, images, linked repositories and fonts retain their respective rights and conditions. The project license does not relicense them. Follow primary links for the current terms. A public link is not a grant of permission to redistribute an entire work.
* The library contains original short descriptions with links back to the sources. Record IDs track entries and do not establish ownership, priority, authorship, confirmation or peer review.

## Observations

Based on observations made with the NASA Nancy Grace Roman Space Telescope, including Wide Field Instrument commissioning data in programs 1084 and 1049, obtained from the Mikulski Archive for Space Telescopes at the Space Telescope Science Institute. Consult the [MAST data-use policy](https://archive.stsci.edu/publishing/data-use), [Roman release notes](https://archive.stsci.edu/blog/2026/12-Dec/roman-release.html) and [dataset guide](https://roman-docs.stsci.edu/roman-news-hub/roman-commissioning-datasets). Give credit to the originating program, institution and archive. The [source table](research/sources.json) lists the ten coadds, observation times, exact byte ranges and checksums. The [R18 supplement](public/data/r18-inputs.json) identifies the five additional P1 products and five context cutouts, with original source links, input file lists and hashes. The array extracts retain the coadd values. Display scaling, masking, planted curves, order changes, and simulated sources are our processing.

The [COSMOS-Web Lens Survey](https://arxiv.org/abs/2503.08777) by Nightingale and collaborators provided an independent catalog for the coordinate demonstration. See [the public data release](https://github.com/Jammy2211/COWLS_COSMOS_Web_Lens_Survey), [Mahler et al.](https://arxiv.org/abs/2503.08782) and [Hogg et al.](https://arxiv.org/abs/2503.08785). The comparison uses a position, grade and scale from the relevant row. Its paired display is made from Roman data.

The [earlier research kit](public/archive/Roman-research-kit.zip) includes detailed credits in its README. In particular see [Nagam and Kelly](https://arxiv.org/abs/2612.33956), [their release](https://doi.org/10.5281/zenodo.25469161), [Lines and collaborators](https://arxiv.org/abs/2612.29317), [their release](https://doi.org/10.5281/zenodo.25235257), [Roman Breaker Monitor](https://doi.org/10.5281/zenodo.25125355), [COSMOS ACS](https://doi.org/10.26131/IRSA169), [lenscat](https://doi.org/10.1098/rsta.2024.0168), and the [public streak comparison](https://skydex.org/roman-j173322-grism). The archive contains extracts, our processing and comparisons with known candidates. Retain attribution when reusing them.

## Illustrations

The site uses web-size versions and crops of Roman’s first public images. They illustrate topics and do not generally depict the specific object in a linked study. See [NASA’s media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).

* [Orion Nebula](https://science.nasa.gov/asset/roman/orion-nebula/) and protostar. NASA, STScI and Caltech/IPAC. Processing by Joseph DePasquale, Robert Hurt, Alyssa Pagan, Dario Fadda and Maxime Rizzo.
* [Galactic Center](https://science.nasa.gov/asset/roman/galactic-center/). NASA, STScI and Caltech/IPAC. Processing by Alyssa Pagan, Joseph DePasquale, Robert Hurt, Dario Fadda and Maxime Rizzo.
* [Abell 3128](https://science.nasa.gov/asset/roman/abell-3128/), spiral galaxies and gravitational lens close-ups. NASA, Caltech/IPAC and STScI. Processing by Robert Hurt, Alyssa Pagan, Joseph DePasquale, Dario Fadda, Vihang Mehta and Maxime Rizzo.
* [Fornax A and NGC 1317](https://science.nasa.gov/asset/roman/fornax-a/). NASA, STScI and Caltech/IPAC. Processing by Alyssa Pagan, Joseph DePasquale, Robert Hurt, Dario Fadda and Maxime Rizzo.

DM Sans is distributed under the [SIL Open Font License](public/assets/DM-Sans-LICENSE.txt).

## Daily brief and the four-visit study

The brief links to the [MAST archive](https://mast.stsci.edu/), [ESA ESASky](https://sky.esa.int/), [arXiv](https://arxiv.org/) and [DataCite](https://datacite.org/). Use the original query links under [source checks](https://newfrontiersproject.org/api/today?view=sources) for selection, dates and limits. R18 uses Roman WFI F158 coadds from program 1084. The [study inventory](research/revisit-inputs.json) identifies its products. The unlabeled image sheet is a display of those pixels. Archive checks also include Gaia. Claude and Gemini judgments are attributed to their respective services in the [review log](research/reviews/positions.json). Publication of a review does not imply endorsement or scientific confirmation.

The [R18 correction check](public/data/star-check.json) uses three entries from Gaia Data Release 3 (DR3), including source 1652299521073043456, as returned by a cone query on 2026-12-28. This work has made use of data from the European Space Agency (ESA) mission Gaia (https://www.cosmos.esa.int/gaia), processed by the Gaia Data Processing and Analysis Consortium (DPAC, https://www.cosmos.esa.int/web/gaia/dpac/consortium). Funding for the DPAC has been provided by national institutions, in particular the institutions participating in the Gaia Multilateral Agreement.

## Rubin alerts and Roman matches

Selected alert measurements are from the NSF–DOE Vera C. Rubin Observatory's Legacy Survey of Space and Time. See [Rubin alerts and brokers](https://rubinobservatory.org/for-scientists/data-products/alerts-and-brokers). The project uses public broker services and does not represent the observatory or a broker.

- This work uses the Fink community's data services and resources, supported by LSST-France and CNRS/IN2P3. See [Fink acknowledgments](https://fink-broker.org/cite/) and [Möller et al. (2021)](https://arxiv.org/abs/2009.10185).
- The ALeRCE broker supplies LSST object positions, detections and preliminary model outputs through the [ALeRCE public services](https://science.alerce.online/alerce-lsst/) and [TAP](https://science.alerce.online/services/accessing-data-tap/). See [Förster et al. (2021)](https://doi.org/10.3847/1538-3881/abe9bc).
- Map pins come from the linked library entries, including [Skydex](https://skydex.org/) for RF0820. The F158 visit times come from STScI's [Mikulski Archive for Space Telescopes](https://mast.stsci.edu/). The project computes separations, grid locations and time differences. Cite the original records, broker data and image products when reusing these comparisons.

The source IDs, direct links and observation times for the two worked inputs are in [rubin-example.json](public/data/rubin-example.json). [DAILY.md](DAILY.md) describes the selection limits and how to cite saved editions.

## R19 · Two motion candidates

The original candidate studies are [Skydex B48 in the Euclid Deep Field South](https://skydex.org/roman-euclid-edfs-faint-proper-motion-candidates) and [J100000.94+023101.1 in COSMOS](https://skydex.org/roman-j100000-023101-fast-white-dwarf-candidate) by @pmcao (Phuong M. Cao), Anna Cao and Alex Cao. Their [pinned source tables](public/review/motion/inputs.json) supply the earlier astrometry. R19 contributes the alert comparisons, measurements, methodology and displays.

- R19 also uses NASA Nancy Grace Roman Space Telescope commissioning programs 1062 and 1049. NASA’s Science Mission Directorate supports Roman. We obtained WFI coadds from MAST at STScI, operated by AURA under NASA contract NAS5-26555. See the [Roman credit guidance](https://roman-docs.stsci.edu/roman-acknowledgements-and-citation-guidelines).
- For the Rubin images and catalog fields, see the NSF–DOE Vera C. Rubin Observatory [alert production reference](https://doi.org/10.71929/rubin/3019817), [LSST Prompt Products](https://doi.org/10.71929/rubin/3020138), [LSSTCam](https://doi.org/10.71929/rubin/2571927) and [Science Pipelines](https://doi.org/10.3847/1538-4365/aeb5ed). ALeRCE supplied public alert cutouts and detections. Fink supplied matching measurements and template dates. The [Rubin citation page](https://prompt-products.lsst.io/cite.html) and broker references above apply.
- This work has made use of the Quick Release (Q1) data from the Euclid mission of the European Space Agency (ESA). See the [Euclid Q1 MER catalog at NASA/IPAC IRSA](https://doi.org/10.26131/IRSA602) and [release information](https://irsa.ipac.caltech.edu/data/Euclid/docs/overview_q1.html).
- The [Hubble Source Catalog v3](https://archive.stsci.edu/hst/hsc/) from STScI and MAST provided a check on NASA/ESA Hubble observations in programs 9822 and 12328. We also queried [ESA Gaia DR3](https://www.cosmos.esa.int/web/gaia/dr3) as processed by the Gaia Data Processing and Analysis Consortium.
- Claude (Anthropic) and Gemini (Google) provided separate visual and numerical assessments. Model names, disclosed uncertainty about the Gemini version, inputs, responses and analyst checks are in the [review record](public/data/motion-reviews.json). These are AI-generated opinions. Neither provider endorses the study.

## R20 and the Roman and Rubin review queue

R20 reuses the two R19 visits and the earlier tracks credited above. The [review record](public/data/background-reviews.json) preserves separate judgments by Claude and Gemini on the same numerical summary. Analyst corrections are listed separately. The project operator initiated those reviews manually.

The [review packets](research/lead-packets.md) use the Rubin, ALeRCE, Fink, Roman, MAST and Gaia resources cited above. The [Roman index](public/data/lead-coverage.json) lists the three STScI MAST queries for the commissioning F158 products. Individual evidence records link to the originating images, object lookups and product dates when available. Packet displays are derived from those public data. The original providers retain their rights and acknowledgment requirements.
