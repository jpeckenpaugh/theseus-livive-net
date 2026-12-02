#!/usr/bin/env python3
"""Build the in-app document library from the Markdown sources.

Outputs:
  web/library/docs/<id>.html   reader HTML fragment (Pandoc)
  web/library/docs/<id>.md     exact Markdown download
  web/library/docs/<id>.pdf    generated reading PDF (Pandoc + Typst)
  web/library/downloads/*.pdf  original scans, if any
  web/data/documents.json      manifest + TOC + file sizes

Requires: pandoc and typst on PATH.
"""
from __future__ import annotations

import html
import json
import re
import shutil
import subprocess
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS_OUT = ROOT / "web" / "library" / "docs"
DOWNLOADS_OUT = ROOT / "web" / "library" / "downloads"
MANIFEST = ROOT / "web" / "data" / "documents.json"
REPO = "https://github.com/jpeckenpaugh/theseus-livive-net/blob/main"

DOCUMENTS = [
    {
        "id": "apparatus",
        "title": "Under the table: the Theseus apparatus",
        "description": "The carriage, electromagnet, motors, reed switches, relay banks, and power supply beneath the 5×5 maze.",
        "source": "docs/apparatus.md",
        "citation": "Theseus project, apparatus notes",
        "rights": "Project documentation",
    },
    {
        "id": "shannon-1951",
        "title": "Presentation of a Maze-Solving Machine",
        "description": "Verified transcript of Shannon's 1951 Macy Conference talk and the full question-and-answer session, printed pages 173–180.",
        "source": "docs/sources/transcripts/shannon-1951-presentation-of-a-maze-solving-machine.md",
        "original": "docs/sources/Shannon-1951-Presentation-of-a-Maze-Solving-Machine.pdf",
        "originalName": "shannon-1951-original.pdf",
        "citation": "Claude Shannon, “Presentation of a Maze-Solving Machine,” Macy Conference 1951, printed pp. 173–180.",
        "rights": "Original scan: third-party archival material. Transcript: project documentation.",
    },
    {
        "id": "popular-science-1952",
        "title": "This Mouse Is Smarter Than You Are",
        "description": "Verified transcript of John Pfeiffer's March 1952 Popular Science article, printed pages 99–101.",
        "source": "docs/sources/transcripts/popular-science-1952-this-mouse-is-smarter-than-you-are.md",
        "original": "docs/sources/Shannon-Maze-Popular-Science-Mar-1952.pdf",
        "originalName": "popular-science-1952-original.pdf",
        "citation": "John Pfeiffer, “This Mouse Is Smarter Than You Are,” Popular Science, March 1952, pp. 99–101.",
        "rights": "Original scan: third-party archival material. Transcript: project documentation.",
    },
    {
        "id": "references",
        "title": "Reference collection",
        "description": "Survey of codebases, demos, replicas, primary sources, and the simulation specification.",
        "source": "docs/references.md",
        "citation": "Theseus project, reference survey",
        "rights": "Project documentation",
    },
    {
        "id": "corpus-notes",
        "title": "Corpus notes",
        "description": "Architecture notes across the GitHub corpus: the mine-sm lineage, wasm-fb, cc-livive, and adjacent projects.",
        "source": "docs/corpus-notes.md",
        "citation": "Theseus project, corpus notes",
        "rights": "Project documentation",
    },
    {
        "id": "sources",
        "title": "Source provenance",
        "description": "Original URLs, checksums, and provenance for the mirrored papers, film, articles, and scans.",
        "source": "docs/sources/SOURCES.md",
        "citation": "Theseus project, source provenance",
        "rights": "Project documentation",
    },
    {
        "id": "audio-provenance",
        "title": "Synthetic voice provenance",
        "description": "How the synthetic “Shannon reads Shannon” track was made, its reference clip, settings, and ethical note.",
        "source": "docs/sources/transcripts/audio/README.md",
        "citation": "Theseus project, audio provenance",
        "rights": "Project documentation",
    },
    {
        "id": "project-readme",
        "title": "Theseus project README",
        "description": "The Rust core, WASM wrapper, browser shell, test suites, and project structure.",
        "source": "README.md",
        "citation": "Theseus project, README",
        "rights": "Project documentation",
    },
]


def run(args: list[str]) -> None:
    print("$", " ".join(args), flush=True)
    subprocess.run(args, check=True, cwd=ROOT)


def parse_toc(fragment: str) -> list[dict]:
    entries = []
    for match in re.finditer(r"<h([1-3]) id=\"([^\"]+)\">(.*?)</h\1>", fragment, re.S):
        level, anchor, title = match.groups()
        title = re.sub(r"<[^>]+>", "", title)
        entries.append(
            {
                "level": int(level),
                "id": anchor,
                "title": html.unescape(title).strip(),
            }
        )
    return entries


def size(path: Path) -> int | None:
    return path.stat().st_size if path.is_file() else None


def main() -> int:
    DOCS_OUT.mkdir(parents=True, exist_ok=True)
    DOWNLOADS_OUT.mkdir(parents=True, exist_ok=True)
    (ROOT / "web" / "data").mkdir(parents=True, exist_ok=True)

    manifest = []
    for doc in DOCUMENTS:
        source = ROOT / doc["source"]
        if not source.is_file():
            raise SystemExit(f"missing source: {source}")

        doc_id = doc["id"]
        md_out = DOCS_OUT / f"{doc_id}.md"
        html_out = DOCS_OUT / f"{doc_id}.html"
        pdf_out = DOCS_OUT / f"{doc_id}.pdf"

        shutil.copy2(source, md_out)

        run(
            [
                "pandoc",
                str(source),
                "-f",
                "markdown",
                "-t",
                "html5",
                "--wrap=none",
                "-o",
                str(html_out),
            ]
        )
        fragment = html_out.read_text(encoding="utf-8")
        toc = parse_toc(fragment)

        pdf_args = [
            "pandoc",
            str(source),
            "-f",
            "markdown",
            "-o",
            str(pdf_out),
            "--pdf-engine=typst",
            "--toc",
            "--number-sections",
            "--metadata",
            f"title={doc['title']}",
            "--metadata",
            "author=Theseus project",
            "--metadata",
            f"date={date.today().isoformat()}",
        ]
        run(pdf_args)

        original_out = None
        if doc.get("original"):
            original = ROOT / doc["original"]
            if not original.is_file():
                raise SystemExit(f"missing original PDF: {original}")
            original_out = DOWNLOADS_OUT / doc.get(
                "originalName", f"{doc_id}-original.pdf"
            )
            shutil.copy2(original, original_out)

        manifest.append(
            {
                "id": doc_id,
                "title": doc["title"],
                "description": doc["description"],
                "source": doc["source"],
                "sourceUrl": f"{REPO}/{doc['source']}",
                "citation": doc["citation"],
                "rights": doc["rights"],
                "html": f"library/docs/{doc_id}.html",
                "markdown": f"library/docs/{doc_id}.md",
                "pdf": f"library/docs/{doc_id}.pdf",
                "originalPdf": (
                    f"library/downloads/{original_out.name}" if original_out else None
                ),
                "markdownBytes": size(md_out),
                "pdfBytes": size(pdf_out),
                "originalPdfBytes": size(original_out) if original_out else None,
                "toc": toc,
            }
        )

    MANIFEST.write_text(
        json.dumps(
            {
                "generated": date.today().isoformat(),
                "documents": manifest,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"wrote {MANIFEST.relative_to(ROOT)} ({len(manifest)} documents)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
