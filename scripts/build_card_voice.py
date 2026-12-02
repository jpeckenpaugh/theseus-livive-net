#!/usr/bin/env python3
"""Render the library card text in Shannon's cloned voice.

Each clip reads the card title, quote, and descriptive body, not just the
single-sentence quote.

Run with the chtbx-livive-net virtualenv:

  /Users/jarad/git/chtbx-livive-net/.venv/bin/python scripts/build_card_voice.py

Outputs:
  web/library/audio/quotes/<card-id>.mp3
  updates web/data/library.json with card.voice {audio,duration,text}
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILM = ROOT / "docs/sources/bell-labs-theseus-1952.mp4"
LIBRARY = ROOT / "web/data/library.json"
AUDIO_DIR = ROOT / "web/library/audio/quotes"
REF = Path(tempfile.gettempdir()) / "theseus-shannon-ref.wav"
TMP = Path(tempfile.gettempdir()) / "theseus-card-audio"


def extract_ref() -> None:
    if REF.is_file():
        return
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-ss", "62.59", "-t", "10",
            "-i", str(FILM), "-vn", "-ac", "1", "-ar", "24000",
            str(REF),
        ],
        check=True,
    )


def normalize(text: str) -> str:
    text = text.strip().strip("“”\"'")
    text = re.sub(r"\s+", " ", text)
    for a, b in [
        ("5 x 5", "five by five"),
        ("90°", "90 degrees"),
        ("Figure 8", "Figure eight"),
        ("to-that", "to that"),
        ("Rust/WASM", "Rust and WebAssembly"),
    ]:
        text = text.replace(a, b)
    return text


def voice_text(card: dict) -> str:
    """The full spoken card: title, source quote, and description."""
    parts = []
    for key in ("title", "quote", "body"):
        value = normalize(card.get(key) or "")
        if not value:
            continue
        if value[-1] not in ".!?":
            value += "."
        parts.append(value)
    return "\n\n".join(parts)


def split_chunks(text: str, max_chars: int = 240) -> list[str]:
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    chunks = []
    for paragraph in paragraphs:
        sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z\"“])", paragraph)
        current = ""
        for sentence in sentences:
            sentence = sentence.strip()
            if not sentence:
                continue
            candidate = f"{current} {sentence}".strip()
            if current and len(candidate) > max_chars:
                chunks.append(current)
                current = sentence
            else:
                current = candidate
        if current:
            chunks.append(current)
    return chunks


def main() -> int:
    extract_ref()
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    TMP.mkdir(parents=True, exist_ok=True)

    import numpy as np
    import soundfile as sf
    import torch
    from chatterbox.tts import ChatterboxTTS

    data = json.loads(LIBRARY.read_text())
    cards = [
        c
        for c in data["cards"]
        if (c.get("quote") or "").strip() or (c.get("body") or "").strip()
    ]
    print(f"cards with descriptive text: {len(cards)}", flush=True)

    model = ChatterboxTTS.from_pretrained(device="mps")
    sr = model.sr
    generated = 0

    with torch.inference_mode():
        for index, card in enumerate(cards, 1):
            text = voice_text(card)
            chunks = split_chunks(text)
            pieces = []
            for chunk_index, chunk in enumerate(chunks):
                torch.manual_seed(4200 + index * 17 + chunk_index)
                wav = model.generate(
                    chunk,
                    audio_prompt_path=str(REF),
                    exaggeration=0.45,
                    cfg_weight=0.5,
                    temperature=0.7,
                )
                audio = wav.squeeze(0).detach().cpu().numpy().astype(np.float32)
                peak = float(np.max(np.abs(audio)))
                if peak > 0.99:
                    audio *= 0.891 / peak
                pieces.append(audio)
                pieces.append(np.zeros(int(sr * 0.18), dtype=np.float32))
            clip = np.concatenate(pieces)
            peak = float(np.max(np.abs(clip)))
            if peak > 0:
                clip *= 0.891 / peak

            wav_path = TMP / f"{card['id']}.wav"
            mp3_path = AUDIO_DIR / f"{card['id']}.mp3"
            sf.write(str(wav_path), clip, sr)
            subprocess.run(
                [
                    "ffmpeg", "-y", "-loglevel", "error",
                    "-i", str(wav_path), "-ac", "1", "-ar", "24000",
                    "-c:a", "libmp3lame", "-b:a", "64k",
                    str(mp3_path),
                ],
                check=True,
            )
            duration = len(clip) / sr
            card["voice"] = {
                "audio": f"library/audio/quotes/{card['id']}.mp3",
                "duration": round(duration, 2),
                "text": text,
                "synthetic": True,
            }
            generated += 1
            # Persist after each clip so an interrupted render keeps its metadata.
            LIBRARY.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
            print(
                f"[{index:02d}/{len(cards):02d}] {duration:5.1f}s "
                f"{card['id']} — {chunks[0][:60]}…",
                flush=True,
            )

    LIBRARY.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote {generated} clips and updated {LIBRARY.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
