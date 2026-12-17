"""
Generate placeholder PDF / PPTX files for every entry in src/content/resources.json
that has no file yet under public/files/, then write the real size, page count and
SHA-256 checksum back into the manifest.

These are SAMPLE files for local development and review only. Replace them with the
real TGS notes (see CONTENT_GUIDE.md) before launch.

Usage:  python scripts/make_sample_files.py [--force]
Needs:  pip install reportlab python-pptx
"""
import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "src" / "content" / "resources.json"
FILES = ROOT / "public" / "files"
FORCE = "--force" in sys.argv


def courses():
    out = {}
    for p in (ROOT / "src" / "content" / "courses").glob("*.json"):
        c = json.loads(p.read_text(encoding="utf-8"))
        out[c["slug"]] = c
    return out


def label(res, cmap):
    c = cmap[res["course"]]
    s = next(x for x in c["subjects"] if x["slug"] == res["subject"])
    parts = [c["title"], s["title"]]
    if res.get("classLevel"):
        parts.insert(1, f"Class {res['classLevel']}")
    if res.get("topic"):
        t = next((x for x in s["topics"] if x["slug"] == res["topic"]), None)
        if t:
            parts.append(t["title"])
    return "  /  ".join(parts)


def make_pdf(path, res, crumb):
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas

    w, h = A4
    pdf = canvas.Canvas(str(path), pagesize=A4)
    pdf.setTitle(res["title"])
    pdf.setAuthor("TGS - Tirumal Sir General Studies")
    pages = 2
    for page in range(1, pages + 1):
        pdf.setFillColorRGB(0.13, 0.17, 0.42)
        pdf.rect(0, h - 70, w, 70, fill=1, stroke=0)
        pdf.setFillColorRGB(1, 1, 1)
        pdf.setFont("Helvetica-Bold", 16)
        pdf.drawString(40, h - 44, "TGS  |  Tirumal Sir General Studies")
        pdf.setFillColorRGB(0.1, 0.1, 0.1)
        pdf.setFont("Helvetica", 10)
        pdf.drawString(40, h - 100, crumb)
        pdf.setFont("Helvetica-Bold", 20)
        pdf.drawString(40, h - 135, res["title"][:60])
        pdf.setFont("Helvetica", 12)
        y = h - 180
        lines = [
            "SAMPLE FILE",
            "",
            "This is a placeholder generated for the website build.",
            "Replace it with the real TGS notes for this topic before launch.",
            "",
            f"Resource id: {res['id']}",
            f"Storage key: {res['storageKey']}",
            f"Page {page} of {pages}",
        ]
        for line in lines:
            pdf.drawString(40, y, line)
            y -= 20
        pdf.showPage()
    pdf.save()
    return pages


def make_pptx(path, res, crumb):
    from pptx import Presentation
    from pptx.util import Pt

    prs = Presentation()
    s1 = prs.slides.add_slide(prs.slide_layouts[0])
    s1.shapes.title.text = res["title"]
    s1.placeholders[1].text = "TGS  |  Tirumal Sir General Studies\nSAMPLE FILE: replace with the real class slides"
    s2 = prs.slides.add_slide(prs.slide_layouts[1])
    s2.shapes.title.text = "About this placeholder"
    body = s2.placeholders[1].text_frame
    body.text = crumb
    for line in (f"Resource id: {res['id']}", f"Storage key: {res['storageKey']}"):
        p = body.add_paragraph()
        p.text = line
        p.font.size = Pt(18)
    prs.save(str(path))
    return 2


def main():
    cmap = courses()
    data = json.loads(MANIFEST.read_text(encoding="utf-8"))
    made = 0
    for res in data:
        path = FILES / res["storageKey"]
        path.parent.mkdir(parents=True, exist_ok=True)
        if FORCE or not path.exists():
            crumb = label(res, cmap)
            pages = make_pdf(path, res, crumb) if res["type"] == "pdf" else make_pptx(path, res, crumb)
            res["pages"] = pages
            made += 1
        raw = path.read_bytes()
        res["sizeBytes"] = len(raw)
        res["checksum"] = "sha256:" + hashlib.sha256(raw).hexdigest()
    MANIFEST.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{made} files generated, {len(data)} manifest entries refreshed")


if __name__ == "__main__":
    main()
