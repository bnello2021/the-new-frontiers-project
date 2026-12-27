"""Recreate the five-page PDF used only for the R06 pilot (optional)."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

from pypdf import PdfReader
from reportlab import rl_config
from reportlab.pdfgen.canvas import Canvas


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New PDF path. Existing files are never replaced.")
    path = parser.parse_args().output
    review = Path(__file__).resolve().parents[2] / "public" / "review"
    manifest = json.loads((review / "manifest.json").read_text(encoding="utf-8"))
    sheets = [review / f"field-{index:02d}.jpg" for index in range(1, 6)]
    for sheet, entry in zip(sheets, manifest[:5], strict=True):
        if sheet.name != entry["file"] or sha256(sheet.read_bytes()).hexdigest() != entry["sha256"]:
            raise ValueError(f"Unexpected blind sheet {sheet.name}")
    rl_config.useA85 = 0
    with path.open("xb") as output:
        canvas = Canvas(output, pagesize=(756, 568), invariant=1, lang="en-US")
        canvas.setTitle("Blind paired observations 1 through 60")
        canvas.setAuthor("The New Frontiers Project")
        canvas.setCreator("The New Frontiers Project")
        for sheet in sheets:
            canvas.drawImage(str(sheet), 0, 0, width=756, height=568)
            canvas.showPage()
        canvas.save()
    doc = PdfReader(path)
    for page, sheet in zip(doc.pages, sheets, strict=True):
        (image,) = page["/Resources"]["/XObject"].values()
        if image.get_object().get_data() != sheet.read_bytes() or page.extract_text():
            raise ValueError(f"Unexpected PDF page for {sheet.name}")
    print(f"Checked five embedded JPEGs in {path.name} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
