from __future__ import annotations

import numpy as np

from src.asr import transcribe as asr


class _Tensor:
    def to(self, _device):
        return self


class _Inputs:
    input_features = _Tensor()
    attention_mask = _Tensor()


class _Processor:
    def __init__(self) -> None:
        self.call_kwargs = None

    def __call__(self, _audio, **kwargs):
        self.call_kwargs = kwargs
        return _Inputs()

    def batch_decode(self, _ids, skip_special_tokens: bool):
        assert skip_special_tokens is True
        return ["Transcripción completa de prueba"]


class _Model:
    def __init__(self) -> None:
        self.generate_kwargs = None

    def generate(self, _input_features, **kwargs):
        self.generate_kwargs = kwargs
        return [[1, 2, 3]]


def test_whisper_long_form_keeps_audio_beyond_thirty_seconds(monkeypatch):
    processor = _Processor()
    model = _Model()
    transcriber = asr.WhisperTranscriber.__new__(asr.WhisperTranscriber)
    transcriber.processor = processor
    transcriber.model = model
    transcriber.device = "cpu"
    transcriber.forced_decoder_ids = [[1, 2]]
    audio = np.ones(asr.TARGET_SAMPLE_RATE * 31, dtype=np.float32)
    monkeypatch.setattr(asr, "load_and_preprocess_audio", lambda *args, **kwargs: audio)

    transcription = transcriber.transcribe("audio_largo.wav")

    assert transcription == "Transcripción completa de prueba"
    assert processor.call_kwargs["truncation"] is False
    assert processor.call_kwargs["padding"] == "longest"
    assert processor.call_kwargs["return_attention_mask"] is True
    assert model.generate_kwargs["return_timestamps"] is True
    assert model.generate_kwargs["attention_mask"] is _Inputs.attention_mask


def test_whisper_short_form_preserves_existing_generation_path(monkeypatch):
    processor = _Processor()
    model = _Model()
    transcriber = asr.WhisperTranscriber.__new__(asr.WhisperTranscriber)
    transcriber.processor = processor
    transcriber.model = model
    transcriber.device = "cpu"
    transcriber.forced_decoder_ids = [[1, 2]]
    audio = np.ones(asr.TARGET_SAMPLE_RATE * 30, dtype=np.float32)
    monkeypatch.setattr(asr, "load_and_preprocess_audio", lambda *args, **kwargs: audio)

    transcriber.transcribe("audio_corto.wav")

    assert "truncation" not in processor.call_kwargs
    assert "return_timestamps" not in model.generate_kwargs
