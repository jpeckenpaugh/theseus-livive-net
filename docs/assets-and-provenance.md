# Assets and provenance

## Source-of-truth manifests

| File | Owns |
|---|---|
| `web/data/library.json` | 28 cards, sections, images, alt text, credits, voice clips, film metadata, document links |
| `web/data/documents.json` | generated document TOCs, HTML/Markdown/PDF paths, sizes, original scans |
| `docs/sources/SOURCES.md` | source URLs, checksums, third-party rights, image provenance |
| `docs/sources/transcripts/` | verified searchable transcriptions |
| `docs/sources/transcripts/audio/README.md` | voice reference, settings, text, and ethical note |

Do not treat `web/library/` as the archival master. It contains generated and
derived web assets. The source scans, film, references, and transcriptions live in
`docs/sources/`.

## Card visuals

Every card in `web/data/library.json` now has `image`, `imageAlt`, and (for newly
added visuals) `imageCredit`. The reader renders the credit beneath the figure.

### Source scans and film frames

| Card | Asset | Source / credit |
|---|---|---|
| `macy-talk` | `macy-talk.jpg` | Title page, Shannon 1951 Macy transcript |
| `macy-circle` | `macy-circle.jpg` | Cover, *Transactions of the Eighth Conference*, 1951 |
| `figure-eight` | `figure-eight.jpg` | Figure 8, Shannon 1951 Macy transcript |
| `popular-science` | `popular-science.jpg` | *Popular Science*, March 1952, via Cyberneticzoo |
| `bell-labs-film` | `bell-labs-film-still.jpg` | Frame from the 1952 Bell Labs film |
| `bell-labs-workshop` | `bell-labs-relays.jpg` | Frame from the 1952 Bell Labs film |

### Online photographs and screenshots

| Card | Asset | Source / credit |
|---|---|---|
| `betty-shannon` | `betty-shannon-theseus.jpg` | Nickknack00, CC BY 4.0, Wikimedia Commons |
| `hnf-replica` | `hnf-replica.jpg` | Heinz Nixdorf MuseumsForum |
| `modern-simulators` | `modern-simulators.jpg` | Screenshot of `rupello/theseus` (GitHub Pages) |
| `rust-wasm-theseus` | `rust-wasm.jpg` | Screenshot of this demo |
| `full-transcript` | `full-transcript.jpg` | Screenshot of this library's document reader |
| `synthetic-voice` | `synthetic-voice.jpg` | Waveform generated from the synthetic voice track |

### Redrawn strategy diagrams

`strategy-explore.jpg`, `strategy-entrance.jpg`, `strategy-goal.jpg`,
`strategy-timeout.jpg`, and `strategy-vector.jpg` are explanatory diagrams
redrawn from Shannon's 1951 descriptions. They are not scans.

There is currently **no committed generator script** for these diagrams, the PDF
crops, film frames, waveform, or page screenshots. They are committed artifacts.
If they must be regenerated, use the original PDFs/film under `docs/sources/` and
update the credits and dimensions. Do not silently replace them with unrelated
stock imagery.

## Card voice clips

- Output: `web/library/audio/quotes/<card-id>.mp3`
- Metadata: `card.voice = { audio, duration, text, synthetic }`
- Text spoken: card **title + quote + description body**, normalized for speech
  (`5 x 5` → “five by five”, `90°` → “90 degrees”, `Rust/WASM` → “Rust and
  WebAssembly”, etc.).
- Voice reference: 10 seconds of Shannon in the Bell Labs film, roughly
  `62.59–72.59`.
- Model: Chatterbox TTS, local Apple MPS.
- Build: `scripts/build_card_voice.py`, with the `chtbx-livive-net` virtualenv.
- Current render: 28 clips, about 16.2 minutes total, ~7.9 MB.

The script persists `library.json` after each clip so an interrupted render keeps
the clips already completed. Re-running it overwrites all 28 clips.

The static site only plays these pre-rendered files. It does not synthesize
arbitrary text in the browser, and there is no TTS backend.

## Document pipeline

`scripts/build_docs.py` reads Markdown under `docs/`, runs Pandoc, and uses Typst
for the reading PDFs. It writes:

```text
web/library/docs/<id>.html
web/library/docs/<id>.md
web/library/docs/<id>.pdf
web/library/downloads/<original-scan>.pdf
web/data/documents.json
```

The document reader fetches the HTML fragment, builds its TOC from the manifest,
and links downloads. Original scans are third-party archival material.

Requirements: `pandoc`, `typst`, and `pdftoppm`/PDF tools only when regenerating
page images.

## Film metadata

`web/data/library.json` stores the Bell Labs film card's `video` object:

- privacy-enhanced YouTube ID `_9_AEVQ_p74`;
- title and Archive.org fallback;
- five chapter timestamps.

The iframe is created only after a user opens the film. It is removed when the
view closes or the shell leaves the library.

## Rights and labelling rules

- Third-party scans, photos, film frames, and screenshots keep their original
  terms. This repository's code license does not cover them.
- Keep `imageCredit` visible in the card reader when adding new visuals.
- Keep the synthetic-voice badge and “not a recording” note visible.
- Do not present generated audio as an archival recording.
- Update `docs/sources/SOURCES.md` whenever a source URL, credit, or license is
  added or corrected.

## Asset versioning

When changing shell CSS/JS, bump the shared query string in `web/index.html` and
`web/app.js` imports. Data and media filenames do not need the shell version, but
changing their paths should be reflected in the manifests.
