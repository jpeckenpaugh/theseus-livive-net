# Transcriptions

Text transcriptions of the scanned PDFs in `docs/sources/`. Both were produced
by rendering every page at 300 dpi, running Tesseract OCR, and then proofreading
each page against the image. Bracketed text marks figures, editorial
descriptions, or uncertain readings; it is not part of the original.

| File | Source | Pages | Length | Role |
|---|---|---|---:|---|
| [`shannon-1951-presentation-of-a-maze-solving-machine.md`](shannon-1951-presentation-of-a-maze-solving-machine.md) | `../Shannon-1951-Presentation-of-a-Maze-Solving-Machine.pdf` | 10 PDF pages: cover, contents, printed pp. 173–180 | ~3,800 words | Primary source: the machine, strategy, Figure 8, and full Q&A |
| [`popular-science-1952-this-mouse-is-smarter-than-you-are.md`](popular-science-1952-this-mouse-is-smarter-than-you-are.md) | `../Shannon-Maze-Popular-Science-Mar-1952.pdf` | 3 PDF pages: printed pp. 99–101 | ~1,140 words | Secondary source: popular account, hardware details, photographs |

Both originals are image-only scans with no text layer. The transcriptions
preserve the printed wording, spelling, punctuation, speaker labels, captions,
and page numbers; apparent errors in the originals are reproduced and noted in
the relevant transcriber's note.

## Synthetic reading

`audio/` documents the synthetic “Shannon reads Shannon” reconstructions:

- a 7:30 reading of selected presentation passages, served at
  `web/audio/shannon-1951-synthetic-voice.mp3` and available in the browser demo
  under the **Voice** tab;
- 28 library card readings under `web/library/audio/quotes/`, each reading the
  card title, quote, and full description.

Both were cloned from a 10-second sample of Shannon's voice in the 1952 Bell Labs
film and rendered with Chatterbox. They are not actual recordings; see
`audio/README.md` for the reference, settings, text normalizations, and per-card
pipeline.

A third, typeset six-page copy of the 1951 talk with a text layer is kept in the
`loombench-livive-net` project at
`assets/tmp1/conduit/sidecar/shannon-maze-demonstration.pdf`. It is not part of
this repository.
