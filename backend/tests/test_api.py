import io
import wave
from fastapi.testclient import TestClient
from main import app


def sample_wav():
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(1)
        audio.setsampwidth(2)
        audio.setframerate(16000)
        audio.writeframes(b"\x00\x00" * 16000)
    return output.getvalue()


def test_predict():
    with TestClient(app) as client:
        assert client.get("/health").json()["mode"] == "mock"
        response = client.post("/predict", files={"file": ("sample.wav", sample_wav(), "audio/wav")})
        assert response.status_code == 200
        data = response.json()
        assert data["label"] == "Happy"
        assert data["simulated"] is True
        assert abs(sum(data["scores"].values()) - 1) < 1e-8
        assert data["duration_seconds"] == 1


def test_invalid_wav():
    with TestClient(app) as client:
        for data in (b"", b"not a wav", sample_wav()[:-20]):
            assert client.post("/predict", files={"file": ("bad.wav", data, "audio/wav")}).status_code == 422


def test_size_limit(monkeypatch):
    import main
    monkeypatch.setattr(main, "MAX_AUDIO_BYTES", 100)
    with TestClient(app) as client:
        assert client.post("/predict", files={"file": ("sample.wav", sample_wav(), "audio/wav")}).status_code == 413
