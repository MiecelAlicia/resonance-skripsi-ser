"""XLS-R feature extraction and BiLSTM classifier from Final_Modelling.ipynb."""
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

BACKBONE = "facebook/wav2vec2-xls-r-300m"
BACKBONE_REVISION = "1a640f3"
SAMPLE_RATE = 16_000
MAX_FRAMES = 225


class SSLBiLSTMAttention(nn.Module):
    def __init__(self, in_dim: int, lstm_h: int, lstm_l: int, drop: float, in_drop: float):
        super().__init__()
        self.in_norm = nn.Sequential(nn.LayerNorm(in_dim), nn.Dropout(in_drop))
        self.lstm = nn.LSTM(
            in_dim, lstm_h, num_layers=lstm_l, batch_first=True,
            bidirectional=True, dropout=drop if lstm_l > 1 else 0.0,
        )
        hidden_size = 2 * lstm_h
        self.attn = nn.Sequential(nn.Linear(hidden_size, 128), nn.Tanh(), nn.Linear(128, 1))
        self.head = nn.Sequential(
            nn.Linear(hidden_size, 128), nn.ReLU(), nn.Dropout(drop), nn.Linear(128, 4),
        )

    def forward(self, features: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
        sequence, _ = self.lstm(self.in_norm(features))
        scores = self.attn(sequence).squeeze(-1).masked_fill(~mask, -1e9)
        attention = scores.softmax(dim=1).unsqueeze(-1)
        return self.head((attention * sequence).sum(dim=1))


class XLSRPredictor:
    def __init__(self, checkpoint_path: Path) -> None:
        from librosa import load
        from transformers import AutoFeatureExtractor, Wav2Vec2Model

        checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=True)
        if (checkpoint.get("name"), checkpoint.get("tag")) != ("xls_r_300m_bilstm_attn", "id"):
            raise ValueError("Expected the XLS-R 300M BiLSTM-Attention ID-only baseline checkpoint.")
        config = checkpoint["cfg"]
        self.classifier = SSLBiLSTMAttention(
            in_dim=config["in_dim"], lstm_h=config["lstm_h"], lstm_l=config["lstm_l"],
            drop=config["drop"], in_drop=config["in_drop"],
        )
        self.classifier.load_state_dict(checkpoint["model_state"])
        self.classifier.eval()

        self.load_audio = load
        self.feature_extractor = AutoFeatureExtractor.from_pretrained(BACKBONE, revision=BACKBONE_REVISION)
        self.backbone = Wav2Vec2Model.from_pretrained(BACKBONE, revision=BACKBONE_REVISION).eval()
        if self.backbone.config.hidden_size != config["in_dim"]:
            raise ValueError("The XLS-R encoder and classifier dimensions do not match.")

    @torch.inference_mode()
    def probabilities(self, wav_path: Path) -> list[float]:
        waveform, _ = self.load_audio(wav_path, sr=SAMPLE_RATE, mono=True)
        inputs = self.feature_extractor(waveform, sampling_rate=SAMPLE_RATE, return_tensors="pt")
        layers = torch.stack(self.backbone(**inputs, output_hidden_states=True).hidden_states)
        features = F.layer_norm(layers, (layers.shape[-1],)).mean(dim=0)
        frames = features.shape[1]
        # The notebook crops encoder frames, so the encoder sees the full recording.
        start = max(0, (frames - MAX_FRAMES) // 2)
        features = features[:, start:start + MAX_FRAMES, :]
        features = F.pad(features, (0, 0, 0, MAX_FRAMES - features.shape[1]))
        mask = (torch.arange(MAX_FRAMES) < frames).unsqueeze(0)

        return self.classifier(features, mask).softmax(dim=-1)[0].tolist()
