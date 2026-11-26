# Resonance — Speech Emotion Recognition

A React + TypeScript + Vite frontend with Tailwind CSS and a locally adapted shadcn/ui Button (Radix Slot/CVA), plus a FastAPI backend. Four fixed labels: Neutral, Happy, Sad, Angry. The approved Resonance visual design remains in place.

## 1. Run the frontend (no server needed)

Requires Node.js 22.18+ LTS (or newer compatible version).

```sh
npm ci
npm run dev
npm test
npm run build
```

Open the URL Vite prints. The optional `.env.example` documents frontend settings. With no VITE_API_URL, the app simulates results entirely in the browser. A workflow example never sends audio. The public build hides prototype state controls by default.

## 2. Run with the included FastAPI mock

Use Python 3.11 or 3.12, and run these commands from the project root:

```sh
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

In Windows PowerShell, activate with `.venv\Scripts\Activate.ps1`. From the project root in another terminal, copy `.env.example` to `.env.local`, set `VITE_API_URL=http://127.0.0.1:8000`, then restart `npm run dev`. Upload or record a real clip to call the server. The result is still explicitly simulated until the adapter is implemented. Interactive API docs: http://127.0.0.1:8000/docs.

## 3. Audio behavior

- Upload: readable RIFF/WAVE files with a .wav suffix.
- Record: browser MediaRecorder captures a supported codec; Web Audio decodes it and the frontend encodes 16-bit PCM WAV for preview and upload. WAV uploads are also re-encoded to guarantee the same container and sample format. If conversion fails, the user receives a clear error rather than a falsely renamed file.
- Browser decoding may resample to the AudioContext sample rate; the encoder retains the decoded channel count and rate. The backend model must still apply the **same sample rate, channels, feature extraction, padding/trimming and normalization used in research evaluation**.
- A configurable 25 MiB operational limit (not a model specification) applies before and after conversion, and on the backend. Set VITE_MAX_AUDIO_BYTES and MAX_AUDIO_BYTES together if needed. Actual minimum and maximum durations are deliberately unset until the researcher supplies them; backend MIN_AUDIO_SECONDS and MAX_AUDIO_SECONDS enable them.
- Microphone recording requires localhost or HTTPS and browser permission. In-app and unsupported browsers may require WAV upload instead.
- No recordings are retained by the included backend after a request; avoid adding storage or raw audio logging without revisiting user-facing privacy wording.

## 4. Model integration (researcher handoff)

Edit **backend/model_adapter.py** only for model-specific implementation:

1. Add the research framework and inference dependencies to backend/requirements.txt.
2. Put the approved checkpoint in a local directory outside public frontend assets (or configure its location in the adapter). Do not include large or private data in the frontend repository.
3. Implement ResearchModel.__init__ to load the frozen checkpoint once.
4. Implement ResearchModel.predict(wav_path) using the exact research preprocessing and inference. Return Prediction(scores=..., model_version="...", simulated=False). Scores must be finite probabilities for all four classes summing to one; map the checkpoint's index order explicitly.
5. Set MODEL_MODE=live in the backend environment and restart. Unimplemented live mode fails at startup, not silently as a fake prediction.
6. Test reference audio against the research evaluation results before the thesis demonstration.

No model file alone can guarantee compatibility without its architecture, preprocessing, label mapping and inference code. Keep those with the checkpoint.

## 5. API contract

POST /predict takes multipart/form-data, field `file` (16-bit PCM WAV). GET /health reports the backend mode.

Example response (mock):
```json
{
  "label": "Happy",
  "scores": {"Neutral": 0.18, "Happy": 0.68, "Sad": 0.09, "Angry": 0.05},
  "duration_seconds": 6.25,
  "model_version": "demo-v1",
  "simulated": true
}
```

Server chooses the highest-scoring label; the frontend dynamically renders/validates all scores and model metadata. 413 = too large; 422 = invalid WAV or duration; 500 = model failure. Requests support cancellation from the browser, which does not necessarily interrupt inference already running on the server.

## 6. Vercel deployment (frontend)

1. Create a personal Git repository containing this directory, then import it into Vercel. For non-commercial personal thesis use, Hobby is the intended free tier subject to Vercel terms/limits.
2. Select Vite; build command `npm run build`, output `dist`. Existing vercel.json sets both. Deploy with no VITE_API_URL for local mock mode.
3. When the model API is hosted separately over HTTPS, set VITE_API_URL to its origin (no /predict suffix) and redeploy. This is a public frontend setting, not a secret.
4. Set backend CORS_ORIGINS to the exact Vercel URL (comma-separated if multiple origins). Use the same frontend/backend audio limits; configure an ingress request-size limit before exposing the API publicly.
5. Hosting the backend and actual model is separate; choose a host based on model RAM, CPU/GPU and latency needs. This repo does not promise free model compute.

## 7. Test the backend

```sh
cd backend
pip install -r requirements-dev.txt
python -m pytest -q
```

See QA.md for verified checks and remaining real-device/model work. No database or authentication is required for the intended prototype.

## Main files

- src/App.tsx — workflow and UI.
- src/lib/wav.ts, audio.ts — PCM encoding and local audio preparation.
- src/hooks/useRecorder.ts — microphone lifecycle.
- src/services/analysis.ts — mock/Fetch API and response checks.
- src/components/ui/button.tsx — locally adapted shadcn/ui Button, preserve current CSS.
- backend/main.py — API, limits and validation.
- backend/model_adapter.py — checkpoint integration point.
