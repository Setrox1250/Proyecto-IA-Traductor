"""Síntesis zero-shot en inglés con la referencia vocal de XTTS-v2."""

from __future__ import annotations

import os
import re
import tempfile
from pathlib import Path
from typing import Any

import numpy as np
import soundfile as sf
import torch
import yaml

from src.paths import project_path
from src.voice_cloning.audio import DEFAULT_MIN_RMS, validate_audio

DEFAULT_MODEL_ID = "coqui/XTTS-v2"
DEFAULT_TTS_API_MODEL = "tts_models/multilingual/multi-dataset/xtts_v2"
DEFAULT_CONFIG_PATH = project_path("configs", "voice_cloning.yaml")
DEFAULT_MIN_REFERENCE_SEC = 1.0
DEFAULT_MAX_TEXT_CHARS_PER_CHUNK = 220
_TTS_CACHE: dict[tuple[str, str], Any] = {}


def load_voice_cloning_config(config_path: str | Path = DEFAULT_CONFIG_PATH) -> dict:
    path = Path(config_path)
    if path.exists():
        with open(path, "r", encoding="utf-8") as handle:
            return yaml.safe_load(handle) or {}
    return {"model_name": DEFAULT_MODEL_ID, "tts_api_model_name": DEFAULT_TTS_API_MODEL}


def _device() -> str:
    return "cuda" if torch.cuda.is_available() else "cpu"


def get_xtts_model(device: str | None = None):
    """Carga y reutiliza XTTS. La importación pesada se mantiene diferida."""
    if os.environ.get("COQUI_TOS_AGREED") != "1":
        raise RuntimeError(
            "XTTS-v2 requiere aceptar la licencia CPML de Coqui. "
            "Ejecute `export COQUI_TOS_AGREED=1` antes de cargar el modelo."
        )
    cfg = load_voice_cloning_config()
    selected_device = device or _device()
    api_model = cfg.get("tts_api_model_name", DEFAULT_TTS_API_MODEL)
    key = (api_model, selected_device)
    if key not in _TTS_CACHE:
        from TTS.api import TTS

        model = TTS(model_name=api_model, progress_bar=False)
        _TTS_CACHE[key] = model.to(selected_device)
    return _TTS_CACHE[key]


def split_text_for_xtts(
    text: str, max_chars: int = DEFAULT_MAX_TEXT_CHARS_PER_CHUNK
) -> list[str]:
    """Divide texto largo en límites naturales seguros para una llamada XTTS.

    XTTS-v2 puede finalizar una locución prematuramente cuando recibe un texto
    largo. Se priorizan las oraciones y, si una de ellas aún supera el límite,
    se divide únicamente entre palabras.
    """
    normalized = " ".join(text.split())
    if not normalized:
        raise ValueError("El texto a sintetizar no puede estar vacío.")
    if max_chars < 1:
        raise ValueError("El límite de caracteres por bloque debe ser positivo.")

    sentences = re.split(r"(?<=[.!?])\s+", normalized)
    units: list[str] = []
    for sentence in sentences:
        if len(sentence) <= max_chars:
            units.append(sentence)
            continue

        words = sentence.split()
        current: list[str] = []
        current_length = 0
        for word in words:
            proposed_length = current_length + len(word) + (1 if current else 0)
            if current and proposed_length > max_chars:
                units.append(" ".join(current))
                current = [word]
                current_length = len(word)
            else:
                current.append(word)
                current_length = proposed_length
        if current:
            units.append(" ".join(current))

    chunks: list[str] = []
    current = ""
    for unit in units:
        proposed = f"{current} {unit}".strip()
        if current and len(proposed) > max_chars:
            chunks.append(current)
            current = unit
        else:
            current = proposed
    if current:
        chunks.append(current)
    return chunks


def _concatenate_wav_chunks(chunk_paths: list[Path], destination: Path) -> None:
    """Concatena WAVs XTTS conservando la frecuencia, canales y subtipo."""
    arrays: list[np.ndarray] = []
    sample_rate: int | None = None
    channels: int | None = None
    subtype: str | None = None
    for path in chunk_paths:
        info = sf.info(path)
        samples, rate = sf.read(path, dtype="float32", always_2d=True)
        if sample_rate is None:
            sample_rate, channels, subtype = rate, samples.shape[1], info.subtype
        elif rate != sample_rate or samples.shape[1] != channels:
            raise RuntimeError("XTTS generó bloques WAV con formatos incompatibles.")
        arrays.append(samples)

    if sample_rate is None or channels is None or subtype is None:
        raise RuntimeError("XTTS no generó ningún bloque de audio.")
    sf.write(destination, np.concatenate(arrays, axis=0), sample_rate, subtype=subtype)


def synthesize(
    text: str,
    reference_audio: str,
    output_path: str,
    language: str = "en",
) -> str:
    """Genera un WAV zero-shot usando *reference_audio* como voz de referencia."""
    if not isinstance(text, str) or not text.strip():
        raise ValueError("El texto a sintetizar no puede estar vacío.")
    reference = Path(reference_audio)
    output = Path(output_path)
    if output.suffix.lower() != ".wav":
        raise ValueError("XTTS debe escribir un archivo WAV de salida.")
    cfg = load_voice_cloning_config()
    min_reference_sec = float(cfg.get("min_reference_sec", DEFAULT_MIN_REFERENCE_SEC))
    max_text_chars = int(
        cfg.get("max_text_chars_per_chunk", DEFAULT_MAX_TEXT_CHARS_PER_CHUNK)
    )
    validate_audio(
        reference,
        min_duration_sec=min_reference_sec,
        min_rms=DEFAULT_MIN_RMS,
    )
    output.parent.mkdir(parents=True, exist_ok=True)

    chunks = split_text_for_xtts(text, max_text_chars)
    model = get_xtts_model()
    with tempfile.TemporaryDirectory(prefix=f".{output.stem}-", dir=output.parent) as directory:
        temporary_dir = Path(directory)
        chunk_paths: list[Path] = []
        for index, chunk in enumerate(chunks):
            chunk_path = temporary_dir / f"chunk-{index:03d}.wav"
            model.tts_to_file(
                text=chunk,
                speaker_wav=str(reference),
                language=language,
                file_path=str(chunk_path),
            )
            chunk_paths.append(chunk_path)
        combined = temporary_dir / output.name
        _concatenate_wav_chunks(chunk_paths, combined)
        combined.replace(output)
    # Se mide; no se asume que el WAV de XTTS sea 24 kHz.
    info = validate_audio(output, min_duration_sec=0.1, min_rms=1e-5)
    if sf.info(output).samplerate != info["sample_rate"]:
        raise RuntimeError("La frecuencia medida del WAV generado es inconsistente.")
    return str(output)
