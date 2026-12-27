"""Render mixed text/scanned PDFs for the archive. Requires PyMuPDF, Pillow and Tesseract kor+eng."""
import csv
import json
import os
import subprocess
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import fitz
from PIL import Image
from render_html_pages import ROOT, normalize_korean_ocr_spacing, render_standalone_html


def span(text, box):
    x, y, w, h = (round(v, 2) for v in (box.x0, box.y0, box.width, box.height))
    return dict(text=text, x=x, y=y, width=w, height=h, fontSize=h)


def recognize(pix, bounds):
    scale = fitz.Rect(0, 0, pix.width, pix.height).torect(bounds)
    result = subprocess.run(
        ["tesseract", "stdin", "stdout", "-l", "kor+eng", "--psm", "6", "tsv"],
        input=pix.tobytes("pnm"), capture_output=True, check=True,
        env={**os.environ, "OMP_THREAD_LIMIT": "1"})
    lines = {}
    rows = csv.DictReader(result.stdout.decode().splitlines(), delimiter="\t", quoting=csv.QUOTE_NONE)
    for r in rows:
        if r["level"] != "5" or float(r["conf"]) < 25 or not r["text"].strip():
            continue
        x, y, w, h = (int(r[k]) for k in ("left", "top", "width", "height"))
        words, box = lines.setdefault((r["block_num"], r["par_num"], r["line_num"]), ([], fitz.Rect()))
        words.append(r["text"])
        box.include_rect(fitz.Rect(x, y, x+w, y+h))
    return [span(normalize_korean_ocr_spacing(" ".join(words)), box * scale)
            for words, box in lines.values()]


def render_chunk(job):
    src, base, offset, first, end = job
    with fitz.open(ROOT / src) as doc:
        for i in range(first, end):
            n = offset + i + 1
            prefix = f"page-{n:03}"
            meta = base / (prefix + ".text.json")
            image = base / (prefix + ".webp")
            if meta.exists() and image.exists() and meta.stat().st_mtime >= (ROOT / src).stat().st_mtime:
                old = json.loads(meta.read_text())
                if old["sourcePdf"] == src and old["sourcePageNumber"] == i + 1:
                    continue
            page = doc[i]
            bounds = page.rect
            scale = 1600 / max(bounds.width, bounds.height)
            pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
            Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(image, quality=84, method=1)
            spans = []
            for block in page.get_text("dict", flags=fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES)["blocks"]:
                for line in block.get("lines", []):
                    text = "".join(s["text"] for s in line["spans"]).strip()
                    box = fitz.Rect(line["bbox"]) * page.rotation_matrix & bounds
                    if text and not box.is_empty:
                        spans.append(span(text, box))
            chars = "".join(s["text"] for s in spans)
            engine = "pdf"
            if len(chars) < 65 or chars.count("\ufffd") > len(chars)*.03:
                found = recognize(pix, bounds)
                engine = "tesseract"
                if len("".join(s["text"] for s in found)) > len(chars) or "\ufffd" in chars:
                    spans = found or spans
                elif spans:
                    engine = "pdf+tesseract"
            data = dict(pageNumber=n, sourcePdf=src, sourcePageNumber=i+1,
                        width=bounds.width, height=bounds.height, spans=spans,
                        text=" ".join(s["text"] for s in spans), ocrEngine=engine,
                        ocrLanguage="kor+eng", displayRenderScale=scale, ocrRenderScale=scale)
            tmp = meta.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
            tmp.replace(meta)


def render(courses, workers=8):
    jobs, outputs = [], []
    for c in courses:
        base = ROOT / c["html"]["assetBase"]
        base.mkdir(parents=True, exist_ok=True)
        count = 0
        for src in c["sourcePdfs"]:
            with fitz.open(ROOT / src) as doc:
                jobs.extend((src, base, count, i, min(i+10, len(doc))) for i in range(0, len(doc), 10))
                count += len(doc)
        outputs.append((c, base, count))
        print(c["title"], count, flush=True)
    with ProcessPoolExecutor(workers) as pool:
        for i, _ in enumerate(pool.map(render_chunk, jobs)):
            if i % 100 == 0:
                print(i, "/", len(jobs), flush=True)
    for c, base, count in outputs:
        pages = []
        engines = set()
        for n in range(1, count+1):
            prefix = f"page-{n:03}"
            meta = base / (prefix + ".text.json")
            p = json.loads(meta.read_text())
            engines.update(p["ocrEngine"].split("+"))
            pages.append({k:p[k] for k in ("pageNumber","sourcePdf","sourcePageNumber","width","height","text","spans")}
                         | dict(image=prefix+".webp", textFile=meta.name))
        manifest = dict(courseId=c["id"], title=c["title"], semesterLabel=c["semesterLabel"],
                        sourcePdf=c["sourcePdfs"][0], sourcePdfs=c["sourcePdfs"], pageCount=count,
                        pages=pages, ocrEngine="+".join(sorted(engines)), ocrLanguage="kor+eng",
                        generatedAt=datetime.now(timezone.utc).isoformat())
        (base/"manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, separators=(",",":")))
        (base/"index.html").write_text(render_standalone_html(manifest))


if __name__ == "__main__":
    import sys
    from render_html_pages import iter_renderable_courses, load_courses
    render([c for c in iter_renderable_courses(load_courses()) if c["semesterId"] == sys.argv[1]])
