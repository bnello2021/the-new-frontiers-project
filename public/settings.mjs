export const projectName='The New Frontiers Project'
export const slug='the-new-frontiers-project'
export const previousSite='https://roman-fieldnotes.vercel.app'
export const projectSite='https://the-new-frontiers-project.vercel.app'
export const site='https://newfrontiersproject.org'
export const repo='https://github.com/bnello2021/the-new-frontiers-project'
export const raw='https://raw.githubusercontent.com/bnello2021/the-new-frontiers-project/main/'
export const release='2027-01-01'
export const version='1.13.0'
export const topics=[
 ['dark-matter','Dark matter','Lensing & mass maps'],
 ['exoplanets','Exoplanets','Planets & host stars'],
 ['galaxies','Galaxies','Galaxies & early light'],
 ['stars','Stars','Stars & stellar systems'],
 ['transients','Transients','Changing light'],
 ['solar-system','Solar system','Nearby moving objects'],
 ['cosmology','Cosmology','Distances & structure'],
 ['instruments','Instruments','Calibration & software']
]
export const groups={
 'Papers':['Preprint','Authors report an analysis. Publication and peer review status may change.'],
 'AstroNotes':['Alert','A rapid report to check against subsequent observations.'],
 'Projects':['Project','A collaboration or activity. Follow the original project for its current status.'],
 'Cycle 1':['Cycle 1 plan','Selected future science. The award alone gives no evidence of analysis of this release.'],
 'NASA teams':['NASA team','A team and its stated remit. Data use needs a separate check.'],
 'Data guide':['Data set','An official dataset guide. Check exposure notes before analysis.'],
 'Deposits':['Deposit','The DOI identifies a release of data, software or text. Its claims need evaluation.'],
 'Code':['Repository','Public code. Review the license and source before running it.'],
 'Skydex':['Community','A public community report that needs independent evaluation.']
}
export const labels=Object.fromEntries(topics.map(t=>t.slice(0,2)))
export const urls={
 mast:'https://archive.stsci.edu/blog/2026/12-Dec/roman-release.html',
 images:'https://science.nasa.gov/astrophysics/programs/cosmic-origins/community/romans-first-images-to-be-revealed/',
 faq:'https://roman-docs.stsci.edu/roman-news-hub/roman-data-access-faq',
 guide:'https://roman-docs.stsci.edu/roman-news-hub/roman-commissioning-datasets',
 quick:'https://outerspace.stsci.edu/spaces/Roman/pages/473858394/Quick%2BStart%2BGuide',
 search:'https://mast.stsci.edu/search/roman/',
 github:repo
}
