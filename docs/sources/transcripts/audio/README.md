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
- **Renderer:** `scripts/render_shannon_voice.py`, run with the
  `chtbx-livive-net` virtualenv. It loads the model once, synthesizes each
  sentence group, concatenates the takes, normalizes, and appends a synthesized
  goal bell.

## Text normalizations for speech

The reading text preserves the transcription, with a few TTS-friendly changes:

- `5 x 5` → “five by five”
- `90°` → “90 degrees”
- `Figure 8` → “Figure eight”
- `to-that` → “to that” (the printed compositor error)

The full transcript remains unchanged in
`shannon-1951-presentation-of-a-maze-solving-machine.md`.

## Ethical note

The voice is inferred from a short archival sample. Do not present the output as
an actual Shannon recording. The audio is a research/demo artifact for the
Theseus project; the underlying 1951 text and 1952 film remain the primary
sources.
