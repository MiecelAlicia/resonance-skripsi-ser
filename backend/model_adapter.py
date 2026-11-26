"""Only this file needs adapting to the research model."""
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
        # Load the exact frozen checkpoint once here. Keep the research framework
        # optional until the model is delivered.
        raise NotImplementedError("Load the research checkpoint in backend/model_adapter.py before enabling live mode.")

    def predict(self, wav_path: Path) -> Prediction:
        # Apply the exact evaluation preprocessing, run inference, map the
        # checkpoint's class indices to EMOTIONS, and return probabilities.
        raise NotImplementedError("Connect the research preprocessing and inference here.")
