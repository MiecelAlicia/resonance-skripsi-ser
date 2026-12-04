import math
import os
import tempfile
import wave
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict
from starlette.concurrency import run_in_threadpool

from model_adapter import EMOTIONS, MockModel, ResearchModel

MAX_AUDIO_BYTES = int(os.getenv("MAX_AUDIO_BYTES", str(25 * 1024 * 1024)))
MODE = os.getenv("MODEL_MODE", "mock").lower()
if MODE not in ("mock", "live"):
    raise RuntimeError("MODEL_MODE must be mock or live")
MIN_DURATION = float(os.getenv("MIN_AUDIO_SECONDS", "0.1" if MODE == "live" else "0"))
MAX_DURATION = float(os.getenv("MAX_AUDIO_SECONDS", "15" if MODE == "live" else "0"))
lock = Lock()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.model = MockModel() if MODE == "mock" else ResearchModel()
    yield


app = FastAPI(title="Resonance API", version="1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if x.strip()],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class Result(BaseModel):
    model_config = ConfigDict(protected_namespaces=())
    label: str
    scores: dict[str, float]
    duration_seconds: float
    model_version: str
    simulated: bool


@app.get("/health")
def health():
    return {"status": "ok", "mode": MODE}


def inspect_wav(path: Path) -> float:
    try:
        with wave.open(str(path), "rb") as audio:
            frames, rate = audio.getnframes(), audio.getframerate()
            if audio.getsampwidth() != 2 or not frames or not rate or audio.getnchannels() < 1:
                raise ValueError()
            if len(audio.readframes(frames)) != frames * audio.getnchannels() * 2:
                raise ValueError()
            duration = frames / rate
    except (wave.Error, EOFError, ValueError, OSError):
        raise HTTPException(422, "Provide a valid, non-empty 16-bit PCM WAV recording.")
    if (MIN_DURATION and duration < MIN_DURATION) or (MAX_DURATION and duration > MAX_DURATION):
        raise HTTPException(422, "Audio duration is outside the configured model limits.")
    return duration


def infer(path: Path, duration: float) -> Result:
    try:
        with lock:
            prediction = app.state.model.predict(path)
        scores = {k: float(v) for k, v in prediction.scores.items()}
        if set(scores) != set(EMOTIONS) or any(not math.isfinite(v) or not 0 <= v <= 1 for v in scores.values()) or abs(sum(scores.values()) - 1) > 0.001:
            raise ValueError("Model output must be four probabilities summing to one")
        if not prediction.model_version or prediction.simulated != (MODE == "mock"):
            raise ValueError("Incorrect model metadata")
        return Result(label=max(EMOTIONS, key=scores.__getitem__), scores=scores, duration_seconds=duration, model_version=prediction.model_version, simulated=prediction.simulated)
    except Exception as exc:
        # Do not return internal model details to the browser.
        raise HTTPException(500, "The model could not analyze this recording. Please try again.") from exc


@app.post("/predict", response_model=Result)
async def predict(file: UploadFile = File(...)):
    try:
        with tempfile.TemporaryDirectory(prefix="resonance-") as directory:
            path = Path(directory) / "audio.wav"
            total = 0
            with path.open("wb") as output:
                while chunk := await file.read(1024 * 1024):
                    total += len(chunk)
                    if total > MAX_AUDIO_BYTES:
                        raise HTTPException(413, "Audio exceeds the configured upload size limit.")
                    output.write(chunk)
            duration = await run_in_threadpool(inspect_wav, path)
            return await run_in_threadpool(infer, path, duration)
    finally:
        await file.close()
