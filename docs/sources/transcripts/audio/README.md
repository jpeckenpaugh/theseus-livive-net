# Shannon reads Shannon — synthetic voice

This is a **synthetic voice reconstruction**, not a recording of Claude Shannon.

- **Audio:** `web/audio/shannon-1951-synthetic-voice.mp3` (7:30, mono 24 kHz, 64 kbps)
- **Text:** `docs/sources/transcripts/shannon-1951-reading.txt` — selected
  presentation passages from the verified 1951 transcript (printed pp. 173–177
  and the vector-field passage on p. 179).
- **Voice reference:** a 10-second excerpt of Shannon speaking in the 1952 Bell
  Labs film, `docs/sources/bell-labs-theseus-1952.mp4`, at roughly
  `62.59–72.59` seconds. Extract with:

  ```sh
  ffmpeg -y -i docs/sources/bell-labs-theseus-1952.mp4 \
    -ss 62.59 -t 10 -vn -ac 1 -ar 24000 /tmp/shannon_ref.wav
  ```

- **Model:** Chatterbox TTS 0.1.7 (`chatterbox-tts`), run locally on Apple MPS.
  Settings: `exaggeration 0.45`, `cfg_weight 0.5`, `temperature 0.7`,
  `seed 42`, one seed per sentence chunk.
- **Renderer (long reading):** `scripts/render_shannon_voice.py`, run with the
  `chtbx-livive-net` virtualenv. It loads the model once, synthesizes each
  sentence group, concatenates the takes, normalizes, and appends a synthesized
  goal bell.
- **Renderer (card clips):** `scripts/build_card_voice.py`. It uses the same
  reference and settings, reads each library card's title, quote, and descriptive
  body, writes `web/library/audio/quotes/<card-id>.mp3`, and updates
  `web/data/library.json` after every clip.

## Per-card readings

The library includes 28 short synthetic readings, one per card. They are not
single-quote snippets: each clip reads the card title, source quote, and full
description. Current render: about 16.2 minutes total, ~7.9 MB, mono 24 kHz,
64 kbps MP3.

Rebuild with:

```sh
/path/to/chtbx-livive-net/.venv/bin/python scripts/build_card_voice.py
```

The script extracts the same ten-second reference from the local Bell Labs film
if it is not already in the temporary directory. It chunks long card text, uses
the same `exaggeration 0.45`, `cfg_weight 0.5`, `temperature 0.7` settings, and
persists metadata incrementally. Re-running it overwrites all 28 clips.

## Text normalizations for speech

The long reading preserves the transcription, with a few TTS-friendly changes:

- `5 x 5` → “five by five”
- `90°` → “90 degrees”
- `Figure 8` → “Figure eight”
- `to-that` → “to that” (the printed compositor error)

Card clips apply the same normalizations plus `Rust/WASM` → “Rust and
WebAssembly”.

The full transcript remains unchanged in
`shannon-1951-presentation-of-a-maze-solving-machine.md`.

## Ethical note

The voice is inferred from a short archival sample. Do not present the output as
an actual Shannon recording. The audio is a research/demo artifact for the
Theseus project; the underlying 1951 text and 1952 film remain the primary
sources.
