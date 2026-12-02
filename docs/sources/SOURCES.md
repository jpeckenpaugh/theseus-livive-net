# Source provenance

All files under `docs/sources/` are third-party material collected for research
and preservation. Copyright remains with the original publishers/authors. This
directory is not covered by any license applied to the simulation code.

Collected 2026-12-02.

## Documents

| File | What it is | Original URL | SHA-256 |
|---|---|---|---|
| `Shannon-1951-Presentation-of-a-Maze-Solving-Machine.pdf` | C. E. Shannon, "Presentation of a Maze-Solving Machine", Macy Conference 1951 (pub. 1952), 10 pp. scan. Primary technical source. | https://cyberneticzoo.com/wp-content/uploads/2009/12/ShannonsMaze51.pdf | `2162515a214d910319c91aadda975ca81801debd1530b8f2b421f3f1687ed877` |
| `Shannon-Maze-Popular-Science-Mar-1952.pdf` | Popular Science, March 1952 feature on the maze-solving mouse. | http://cyberneticzoo.com/wp-content/uploads/2010/04/Shannon-Maze-PopSci_Mar19521.pdf (via Wayback) | `1fa256a06a1e6ef9be685f8a7a06a9984db4ce2314193f75a51e7d2a106916d3` |
| `bell-labs-theseus-1952.mp4` | Bell Labs film (1952) demonstrating Theseus, 30 MB H.264 copy. | https://archive.org/details/1952-claude-shannon-theseus-bell-labs | `aa0c7e24b2d2e3bb35460ea640a0971521049c7d26ac465fa3dcddea444c89df` |
| `cyberneticzoo-1951-maze-solving-mouse.html` | Cyberneticzoo page on the 1951 machine, including Shannon's Berkeley notes. Archived snapshot. | http://web.archive.org/web/20260217064056/https://cyberneticzoo.com/mazesolvers/1951-maze-solving-mouse-claude-shannon-american/ | — |
| `cyberneticzoo-1952-theseus.html` | Cyberneticzoo page on the 1952 Theseus, reproducing the *Electrical Engineering* (July 1952) description and press coverage. Archived snapshot. | http://web.archive.org/web/20260602075607/https://cyberneticzoo.com/mazesolvers/1952-%e2%80%93-theseus-maze-solving-mouse-%e2%80%93-claude-shannon-american/ | — |
| `mit-museum-object-2007.030.001.html` | MIT Museum catalogue record for the original Theseus. Archived snapshot. | http://web.archive.org/web/20241226161132/https://mitmuseum.mit.edu/collections/object/2007.030.001 | — |
| `mit-technology-review-2018-mighty-mouse.html` | D. Klein, "Mighty mouse", MIT Technology Review, 19 Dec 2018. | https://www.technologyreview.com/2018/12/19/138508/mighty-mouse/ | — |
| `hnf-replica-of-theseus.html` | HNF museum page on its functional replica. | https://www.hnf.de/en/permanent-exhibition/exhibition-areas/everything-goes-digital/man-robots-living-with-artificial-intelligence-and-robotics/replica-of-theseus.html | — |
| `historyof.ai-shannon.html` | Build log for the historyof.ai display replica. | https://historyof.ai/shannon/ | — |

## Transcriptions

Searchable Markdown transcriptions of the two PDFs are in
`docs/sources/transcripts/`:

- `shannon-1951-presentation-of-a-maze-solving-machine.md` — cover, contents,
  and printed pages 173–180.
- `popular-science-1952-this-mouse-is-smarter-than-you-are.md` — printed pages
  99–101.

These were produced with 300-dpi page renders, Tesseract OCR, and visual
proofreading against the scans. See the folder README for details.

A synthetic “Shannon reads Shannon” reading of selected 1951 passages is
available at `web/audio/shannon-1951-synthetic-voice.mp3`; the voice was cloned
from the 1952 Bell Labs film with Chatterbox.

The library also has 28 pre-rendered card readings under
`web/library/audio/quotes/`. Each reads the card title, quote, and description
using the same voice reference and model, with metadata in
`web/data/library.json`. See `docs/sources/transcripts/audio/README.md` for
provenance, settings, and the disclaimer.

## Images (`docs/sources/images/`)

Scans and photographs hosted by Cyberneticzoo, retrieved from Wayback snapshots:

- `Shannon_Maze-EleEngJul52p672a-x640.jpg` — *Electrical Engineering*, July 1952 article scan.
- `ShannonMazePSMar52p3-x640.jpg` — Popular Science, March 1952 page.
- `mazelife28jul52p45-x640.jpg`, `mazelife28jul52p46a-x640.jpg` — Life, 28 July 1952 pages.
- `Shannon_Maze_1952-x640.jpg` — the maze and mouse.
- `Shannon_Maze_Timelapse_Corner-x640.jpg` — time-lapse trace of a learned run.
- `Theseus_Shannon_MIT-x640.jpg` — Theseus at the MIT Museum.
- `Shannon-Life-p47-x640.jpg` — Shannon with the closed maze unit on its pedestal.
- `Shannon-Life-p68-x640.jpg` — overhead view of the maze top.
- `Shannon-Life-p38-x640.jpg` — close-up of the mouse.
- `ClaudeShannon-x640.jpg` — Shannon portrait.
- `shannon-maus-x640.jpg`, `ces-mouse1-enlarged-x640.jpg` — mouse details.
- `51ShannonMazep1-x640.jpg`, `ShannonMaze2p1-x640.jpg` — 1951 paper figures.
- `Shannon-Berkeley-MazeV1-Notes-1951-p1o2a-x640.jpg`, `...-p2o2a-x640.jpg` — Shannon's handwritten 1951 notes.

Additional web-library visuals under `web/library/`:

- `hnf-replica.jpg` — HNF replica photograph, from the HNF museum page above.
  Credit: Heinz Nixdorf MuseumsForum. Copyright remains with HNF.
- `betty-shannon-theseus.jpg` — Theseus with its lid open at the MIT Museum.
  Photo by Nickknack00, CC BY 4.0, Wikimedia Commons:
  <https://commons.wikimedia.org/wiki/File:Theseus_(1950),_Betty_and_Claude_Shannon,_MIT_Museum.jpg>
- `modern-simulators.jpg` — screenshot of the rupello/theseus 3D browser demo:
  https://rupello.github.io/theseus/ . The upstream repository has no stated
  license; used as a small credited reference image.
- `rust-wasm.jpg` — screenshot of this demo's title screen.
- `full-transcript.jpg` — screenshot of the in-app 1951 transcript reader.
- `strategy-*.jpg` — diagrams redrawn from Shannon's 1951 Macy transcript.
- `macy-talk.jpg`, `macy-circle.jpg`, `figure-eight.jpg` — crops from the
  mirrored 1951 Macy conference scan.
- `bell-labs-film-still.jpg`, `bell-labs-relays.jpg` — frames from the mirrored
  1952 Bell Labs film.
- `popular-science.jpg` — crop from the mirrored Popular Science scan.
- `synthetic-voice.jpg` — waveform generated from the synthetic voice track.

See `docs/assets-and-provenance.md` for the full asset map, card-level credits,
and regeneration commands.

## Other references (not mirrored to disk)

- Shannon Collected Papers: https://archive.org/details/claude-shannon-collected-papers
- Bell Labs film on YouTube: https://www.youtube.com/watch?v=_9_AEVQ_p74
- Code repositories are tracked as git submodules under `vendor/`; see
  `docs/references.md`.
