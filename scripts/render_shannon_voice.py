#!/usr/bin/env python3
"""Render a text in a cloned voice with Chatterbox, then add a goal bell.

Run with the chtbx-livive-net virtualenv, e.g.:

  /Users/jarad/git/chtbx-livive-net/.venv/bin/python \
    scripts/render_shannon_voice.py \
    --ref /tmp/shannon_ref.wav \
    --text /tmp/shannon_script_clean.txt \
    --out web/audio/shannon-1951-synthetic-voice.wav

This is intentionally a local production script: the model, reference clip,
and output are not checked into git by default.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch


def split_chunks(text: str, max_chars: int = 260) -> list[tuple[str, bool]]:
    """Split into sentence groups; the bool marks the end of a paragraph."""
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    chunks: list[tuple[str, bool]] = []

    for paragraph in paragraphs:
        sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z\"“])", paragraph)
        current = ""
        for sentence in sentences:
            sentence = sentence.strip()
            if not sentence:
                continue
            candidate = f"{current} {sentence}".strip()
            if current and len(candidate) > max_chars:
                chunks.append((current, False))
                current = sentence
            else:
                current = candidate
        if current:
            chunks.append((current, True))

    return chunks


def make_bell(sr: int) -> np.ndarray:
    """A soft two-second bell, used as the goal signal."""
    duration = 2.2
    t = np.arange(int(sr * duration), dtype=np.float32) / sr
    bell = (
        0.55 * np.sin(2 * np.pi * 880.0 * t) * np.exp(-3.0 * t)
        + 0.30 * np.sin(2 * np.pi * 1320.0 * t) * np.exp(-4.2 * t)
        + 0.18 * np.sin(2 * np.pi * 1760.0 * t) * np.exp(-5.2 * t)
    )
    attack = np.minimum(1.0, t / 0.012)
    return (bell * attack).astype(np.float32)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ref", required=True, help="Shannon reference WAV")
    parser.add_argument("--text", required=True, help="plain-text script")
    parser.add_argument("--out", required=True, help="output WAV path")
    parser.add_argument("--device", default=None, help="cuda | mps | cpu")
    parser.add_argument("--exaggeration", type=float, default=0.45)
    parser.add_argument("--cfg-weight", type=float, default=0.5)
    parser.add_argument("--temperature", type=float, default=0.7)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--max-chars", type=int, default=260)
    parser.add_argument("--no-bell", action="store_true")
    args = parser.parse_args()

    from chatterbox.tts import ChatterboxTTS

    if not Path(args.ref).is_file():
        parser.error(f"reference clip not found: {args.ref}")
    text = Path(args.text).read_text(encoding="utf-8")
    chunks = split_chunks(text, args.max_chars)
    if not chunks:
        parser.error("no text to render")

    torch_device = args.device
    if torch_device is None:
        if torch.cuda.is_available():
            torch_device = "cuda"
        elif torch.backends.mps.is_available():
            torch_device = "mps"
        else:
            torch_device = "cpu"

    print(f"device={torch_device} chunks={len(chunks)} ref={args.ref}", flush=True)
    model = ChatterboxTTS.from_pretrained(device=torch_device)
    sr = model.sr
    pieces: list[np.ndarray] = []

    with torch.inference_mode():
        for index, (chunk, paragraph_end) in enumerate(chunks, 1):
            torch.manual_seed(args.seed + index)
            wav = model.generate(
                chunk,
                audio_prompt_path=args.ref,
                exaggeration=args.exaggeration,
                cfg_weight=args.cfg_weight,
                temperature=args.temperature,
            )
            audio = wav.squeeze(0).detach().cpu().numpy().astype(np.float32)
            peak = float(np.max(np.abs(audio)))
            if peak > 0.99:
                audio *= 0.891 / peak
            pieces.append(audio)
            gap = 0.45 if paragraph_end else 0.22
            pieces.append(np.zeros(int(sr * gap), dtype=np.float32))
            print(
                f"[{index:02d}/{len(chunks):02d}] {len(audio) / sr:5.1f}s "
                f"{chunk[:70]}...",
                flush=True,
            )

    if not args.no_bell:
        pieces.append(np.zeros(int(sr * 0.6), dtype=np.float32))
        pieces.append(make_bell(sr))
        pieces.append(np.zeros(int(sr * 0.5), dtype=np.float32))

    output = np.concatenate(pieces)
    peak = float(np.max(np.abs(output)))
    if peak > 0:
        output *= 0.891 / peak

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out), output, sr)
    print(f"wrote {out} ({len(output) / sr:.1f}s @ {sr} Hz)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
