#!/usr/bin/env python3
"""Build the lightweight global-search index used by the static archive UI."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
COURSES_PATH = ROOT / "data" / "courses.json"
OUTPUT_PATH = ROOT / "data" / "search-index.json"


def compact_text(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def build_index() -> dict[str, object]:
    archive = json.loads(COURSES_PATH.read_text(encoding="utf-8"))
    entries: list[dict[str, object]] = []

    for semester in archive.get("semesters", []):
        for course in semester.get("courses", []):
            html = course.get("html") or {}
            manifest_path = html.get("manifestPath")

            if html.get("type") != "imageManifest" or not manifest_path:
                continue

            manifest = json.loads((ROOT / manifest_path).read_text(encoding="utf-8"))

            for page in manifest.get("pages", []):
                text = compact_text(page.get("text"))

                if not text:
                    continue

                entries.append(
                    {
                        "courseId": course["id"],
                        "pageNumber": page.get("pageNumber"),
                        "text": text,
                    }
                )

    return {"version": 1, "entries": entries}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT_PATH)
    args = parser.parse_args()

    payload = build_index()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    entries = payload["entries"]
    # Keep each static asset small enough for the archive host.
    chunk_size = 4000
    if len(entries) > chunk_size:
        payload["entries"] = entries[:chunk_size]
        payload["parts"] = []
        for start in range(chunk_size, len(entries), chunk_size):
            part = args.output.with_name(f"{args.output.stem}-{start // chunk_size}.json")
            part.write_text(json.dumps(entries[start:start + chunk_size], ensure_ascii=False,
                                       separators=(",", ":")), encoding="utf-8")
            payload["parts"].append(part.name)
    args.output.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Wrote {len(entries):,} pages to {args.output}")


if __name__ == "__main__":
    main()
