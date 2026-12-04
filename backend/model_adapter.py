"""Prediction contract and model selection for the Resonance API."""
import os
from dataclasses import dataclass
from pathlib import Path
from typing import Mapping

EMOTIONS = ("Neutral", "Happy", "Sad", "Angry")


@dataclass(frozen=True)
class Prediction:
    scores: Mapping[str, float]
    model_version: str
    simulated: bool = False


class MockModel:
    def predict(self, wav_path: Path) -> Prediction:
        return Prediction(dict(zip(EMOTIONS, (0.18, 0.68, 0.09, 0.05))), "demo-v1", True)


class ResearchModel:
    def __init__(self) -> None:
        checkpoint = os.getenv("MODEL_CHECKPOINT")
        if not checkpoint:
            raise RuntimeError("Set MODEL_CHECKPOINT to the XLS-R ID-only baseline .pt file.")
        path = Path(checkpoint).expanduser()
        if not path.is_file():
            raise FileNotFoundError(f"XLS-R checkpoint does not exist: {path}")

        from xlsr import XLSRPredictor

        self.predictor = XLSRPredictor(path)

    def predict(self, wav_path: Path) -> Prediction:
        scores = dict(zip(EMOTIONS, self.predictor.probabilities(wav_path), strict=True))
        return Prediction(scores, "xls-r-300m-bilstm-attention-id-baseline")
