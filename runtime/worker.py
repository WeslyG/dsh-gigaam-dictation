#!/usr/bin/env python3
"""Local GigaAM ONNX worker. The host sends PCM16 and receives JSON over pipes."""
from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import time

from pathlib import Path

if __name__ == "__main__" and "--deps" in sys.argv:
    sys.path.insert(0, sys.argv[sys.argv.index("--deps") + 1])
import numpy as np

SR = 16000
N_FFT = 320
HOP = 160
MIN_DECODE = 5120           # do not score a fragment shorter than 0.32 s
MAX_SAMPLES = 470000        # 29.375 s; keeps log-mel frames below the graph's 3000 limit
PAD_TO = 16320              # short fragments are padded to just over one second
FRAME = SR // 50            # 20 ms, 50 Hz per FFT bin
MIN_RMS = 0.0005            # about -66 dBFS, before padding
CONTEXT = SR                # keep consonants and pauses around the voiced part
WINDOW = np.hanning(FRAME).astype(np.float32)


def speech_window(audio: np.ndarray) -> tuple[tuple[int, int] | None, str]:
    """Cheap prefilter, shared by previews, final results and long-recording splits."""
    count = len(audio) // FRAME
    if not count:
        return None, "unclear" if np.any(audio) else "no_signal"
    frames = audio[:count * FRAME].reshape(count, FRAME)
    centered = frames - frames.mean(axis=1, keepdims=True)
    rms = np.sqrt(np.mean(centered ** 2, axis=1))
    peak = float(rms.max())
    if peak < MIN_RMS:
        return None, "no_signal" if peak < 2 / 32768 else "too_quiet"

    # Measure variation against the recording's own background. A quiet voice in
    # a quiet room can pass even when a louder, steady fan fails.
    active = rms >= max(MIN_RMS, 1.8 * np.percentile(rms, 20))
    # A saturated input can look periodic even with no voice.
    active &= np.mean(np.abs(frames) >= .999, axis=1) < .15
    if active.sum() < 4:
        return None, "unclear"
    power = np.abs(np.fft.rfft(centered[active] * WINDOW)) ** 2
    total = power.sum(axis=1)
    band = power[:, 2:81].sum(axis=1)
    narrow = (power[:, :-2] + power[:, 1:-1] + power[:, 2:]).max(axis=1)
    # Require some spectral peaks in the speech band, but reject a single pure
    # tone. Four frames in 200 ms rule out isolated clicks without requiring a pause.
    voiced = ((band > .60 * total) & (power.max(axis=1) > .085 * total)
              & (narrow < .97 * total))
    hits = np.flatnonzero(active)[voiced]
    if len(hits) < 4 or not np.any(hits[3:] - hits[:-3] < 10):
        return None, "unclear"
    start = max(0, int(hits[0]) * FRAME - CONTEXT)
    end = min(len(audio), (int(hits[-1]) + 1) * FRAME + CONTEXT)
    return (start, end), ""


def confirmed_text(text: str, raw: str | None) -> str:
    """The raw and punctuated heads share one inference. Numbers may differ."""
    if not any(c.isalnum() for c in text):
        return ""
    if raw is not None and not any(c.isalnum() for c in raw):
        return ""
    return text


def join_text(left: str, right: str) -> str:
    left = left.strip()
    right = right.strip()
    if not left:
        return right
    if not right:
        return left
    return f"{left} {right}"


def features(audio: np.ndarray, mel_filters: np.ndarray) -> np.ndarray:
    """GigaAM's log-mel input: non-centred 320-sample periodic Hann STFT, 10 ms hop, 64 HTK mels."""
    x = np.asarray(audio, dtype=np.float32)
    frames = 1 + (len(x) - N_FFT) // HOP
    if frames <= 0:
        return np.empty((1, 64, 0), dtype=np.float32)
    idx = np.arange(N_FFT)[None, :] + HOP * np.arange(frames)[:, None]
    window = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N_FFT) / N_FFT)).astype(np.float32)
    spectrum = np.fft.rfft(x[idx] * window, n=N_FFT, axis=-1)
    power = (spectrum.real.astype(np.float64) ** 2 + spectrum.imag.astype(np.float64) ** 2).astype(np.float32)
    mel = power @ mel_filters
    return np.log(np.clip(mel, 1e-9, 1e9)).T[None].astype(np.float32)


class EngineError(RuntimeError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def configure_embedded_cuda_dlls() -> list:
    """Make pip-installed CUDA/cuDNN DLL directories discoverable by cuDNN's own LoadLibrary calls."""
    site = Path(sys.path[0])
    nvidia = site / "nvidia"
    if not nvidia.is_dir():
        return []
    dirs = sorted({str(dll.parent) for dll in nvidia.rglob("*.dll")})
    for directory in dirs:
        try:
            os.add_dll_directory(directory)
        except OSError:
            pass
    if dirs:
        os.environ["PATH"] = os.pathsep.join([*dirs, os.environ.get("PATH", "")])
    return dirs


class GigaEngine:
    def __init__(self, model_dir: Path, provider: str = "cpu"):
        if provider == "cuda":
            configure_embedded_cuda_dlls()
        import onnxruntime as ort
        import sentencepiece as spm

        started = time.perf_counter()
        self.cfg = json.loads((model_dir / "config.json").read_text(encoding="utf-8"))
        self.mel = np.load(model_dir / "mel_filters.npy")
        self.sp = {
            head: spm.SentencePieceProcessor(model_proto=(model_dir / f"{head}_tokenizer.model").read_bytes())
            for head in self.cfg["heads"]
        }
        self.e2e_index = self.cfg["heads"].index("e2e")
        self.raw_index = self.cfg["heads"].index("raw") if "raw" in self.sp else None
        available = list(ort.get_available_providers())
        target = {"cpu": "CPUExecutionProvider", "cuda": "CUDAExecutionProvider",
                  "directml": "DmlExecutionProvider", "coreml": "CoreMLExecutionProvider"}[provider]
        if target not in available:
            raise EngineError("provider_missing", "Ускоритель недоступен. Выберите CPU в настройках.")
        if provider == "cuda" and hasattr(ort, "preload_dlls"):
            ort.preload_dlls(directory="")
        if hasattr(ort, "disable_telemetry_events"):
            ort.disable_telemetry_events()
        options = ort.SessionOptions()
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")
        options.add_session_config_entry("session.inter_op.allow_spinning", "0")
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
        self.threads = max(1, min(32, int(os.environ.get("GIGAAM_CPU_THREADS", "4"))))
        options.intra_op_num_threads = self.threads
        options.inter_op_num_threads = 1
        options.log_severity_level = 4
        if provider == "directml":
            options.enable_mem_pattern = False
            options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        providers = [(target, {"use_tf32": "0"})] if provider == "cuda" else [target]
        if provider != "cpu":
            providers.append("CPUExecutionProvider")
        try:
            self.enc = ort.InferenceSession(str(model_dir / "encoder.onnx"), options, providers=providers)
            # Leave the small sequential decoder on CPU for partial graph accelerators.
            decoding = providers if provider in ("cuda", "cpu") else ["CPUExecutionProvider"]
            self.adv = ort.InferenceSession(str(model_dir / "advance.onnx"), options, providers=decoding)
            for graph, required in [(self.enc, target), (self.adv, decoding[0] if provider != "cuda" else target)]:
                graph.disable_fallback()
                if graph.get_providers()[0] != required:
                    raise RuntimeError("provider unavailable")
        except Exception as exc:
            raise EngineError("engine_load_failed", "Ошибка ONNX. Проверьте модель или выберите CPU.") from exc
        self.device = provider
        self.dtype = np.float16 if "float16" in self.enc.get_inputs()[0].type else np.float32
        self.load_ms = (time.perf_counter() - started) * 1000.0
        self.loaded_at = time.time()

        # Warm the CUDA graphs and cuDNN plans once so the first caption is quick.
        warm_started = time.perf_counter()
        self._infer(np.zeros(SR, dtype=np.float32))
        self.warmup_ms = (time.perf_counter() - warm_started) * 1000.0

    def info(self) -> dict:
        return {
            "model": os.environ.get("GIGAAM_NAME", "GigaAM"),
            "precision": os.environ.get("GIGAAM_PRECISION", ""),
            "provider": self.device,
            "threads": self.threads,
            "loadMs": round(self.load_ms, 1),
            "warmupMs": round(self.warmup_ms, 1),
        }

    def _infer(self, audio: np.ndarray) -> tuple[str, dict]:
        started = time.perf_counter()
        f = features(audio, self.mel)
        if f.shape[-1] == 0 or f.shape[-1] > 3000:
            raise EngineError("invalid_audio", f"Unsupported feature length: {f.shape[-1]}")
        t0 = time.perf_counter()
        enc_len, proj = self.enc.run(
            None,
            {
                "audio_signal": f.astype(self.dtype, copy=False),
                "length": np.array([f.shape[-1]], dtype=np.int64),
            },
        )
        t1 = time.perf_counter()
        (tokens,) = self.adv.run(
            None,
            {"projected": proj.astype(np.float32), "lengths": enc_len},
        )
        t2 = time.perf_counter()
        row = tokens[:, self.e2e_index, 0]
        text = self.sp["e2e"].decode(row[row >= 0].tolist()).strip()
        raw = None
        if text and self.raw_index is not None:
            row = tokens[:, self.raw_index, 0]
            raw = self.sp["raw"].decode(row[row >= 0].tolist())
        return confirmed_text(text, raw), {
            "inferenceMs": round((t2 - t0) * 1000.0, 1),
            "featureMs": round((t0 - started) * 1000.0, 1),
            "encoderMs": round((t1 - t0) * 1000.0, 1),
            "decoderMs": round((t2 - t1) * 1000.0, 1),
            "totalMs": round((t2 - started) * 1000.0, 1),
        }

    def decode(self, audio: np.ndarray) -> tuple[str, dict]:
        """Score one utterance fragment. Short clips are padded on the right, never on the left."""
        n = len(audio)
        if n <= 0:
            return "", {"inferenceMs": 0.0, "featureMs": 0.0, "encoderMs": 0.0, "decoderMs": 0.0, "totalMs": 0.0}
        if n >= MAX_SAMPLES:
            audio = audio[:MAX_SAMPLES]
        if len(audio) < PAD_TO:
            padded = np.zeros(PAD_TO, dtype=np.float32)
            padded[: len(audio)] = audio
            audio = padded
        return self._infer(audio)


class Session:
    """Audio and preview state for one host-side dictation; no audio reaches disk."""

    def __init__(self, engine: GigaEngine):
        self.engine = engine
        self.start()

    def _decode_fragment(self, audio: np.ndarray) -> str:
        bounds, reason = speech_window(audio)
        if bounds is None:
            self.reason = reason
            self.last_window = None
            return ""
        # This buffer only grows until a split. Reuse exactly the same samples
        # when the user pauses, including when Stop follows the last preview.
        if bounds == self.last_window:
            return self.preview
        lo, hi = bounds
        text, self.last = self.engine.decode(audio[lo:hi])
        self.last_window = bounds
        self.reason = "" if text else "unclear"
        self.decodes += 1
        return text

    @staticmethod
    def _split_point(buf: np.ndarray, incoming: int) -> int:
        """Pick the longest quiet pause in the last 10 s for a long-dictation boundary.

        A comma pause can be as quiet as a full stop, so the widest low-energy run wins
        over a single lucky 100 ms window. This keeps whole sentences on either side
        and leaves at least about 1.5 s of context in the active tail.
        """
        length = len(buf)
        needed = max(1, length + incoming - MAX_SAMPLES + 512)
        min_remove = min(length - 1, max(needed, 16000))
        lo = max(0, length - 10 * SR)
        hi = length - min_remove
        window = 1600
        if hi - lo < window * 2:
            return max(1, min(length - 1, length - 2 * SR))
        squares = np.concatenate(([0.0], np.cumsum(buf.astype(np.float64) ** 2)))
        # 20 ms frames across the search range; a run must last at least 60 ms.
        frame_starts = np.arange(lo, hi - 320 + 1, 160)
        if len(frame_starts) < 3:
            return max(1, min(length - 1, length - 2 * SR))
        frame_energy = np.maximum(0.0, squares[frame_starts + 320] - squares[frame_starts])
        smallest = float(frame_energy.min())
        threshold = max(smallest * 8.0, 1e-9)
        quiet = frame_energy <= threshold
        best_start = best_end = -1
        run_start = -1
        for index, is_quiet in enumerate(np.append(quiet, False)):
            if is_quiet and run_start < 0:
                run_start = index
            elif not is_quiet and run_start >= 0:
                if index - run_start > best_end - best_start:
                    best_start, best_end = run_start, index
                run_start = -1
        if best_end - best_start >= 3:
            pause_start = int(frame_starts[best_start])
            pause_end = int(frame_starts[best_end - 1]) + 320
            return (pause_start + pause_end) // 2
        # No real pause: fall back to the centre of the least energetic 100 ms window.
        positions = np.arange(lo, hi - window + 1, 160)
        if len(positions) == 0:
            return max(1, min(length - 1, length - 2 * SR))
        energies = squares[positions + window] - squares[positions]
        best = positions[int(np.argmin(energies))]
        return int(best + window // 2)

    def _commit_overflow(self, incoming: int) -> None:
        guard = 0
        while len(self.buf) + incoming > MAX_SAMPLES and len(self.buf) > SR // 2 and guard < 4:
            guard += 1
            split = self._split_point(self.buf, incoming)
            left = self.buf[:split]
            self.buf = self.buf[split:].copy()
            text = self._decode_fragment(left)
            self.committed = join_text(self.committed, text)
            self.last_decode_len = 0
            self.last_window = None
            self.preview = ""
        if len(self.buf) + incoming > MAX_SAMPLES:
            # Pathological, still-speech overflow: trim the oldest samples to stay inside the graph limit.
            cut = len(self.buf) + incoming - MAX_SAMPLES
            self.buf = self.buf[cut:].copy()
            self.last_decode_len = 0
            self.last_window = None
            self.preview = ""

    def _refresh_preview(self, force: bool) -> None:
        length = len(self.buf)
        if length == 0:
            self.preview = ""
            return
        mode = os.environ.get("GIGAAM_PREVIEW", "balanced")
        if not force and mode == "final":
            return
        # Increase the interval when inference starts to lag behind capture.
        base = {"live": 6400, "balanced": 12800, "eco": 32000, "final": 0}[mode]
        budget = {"live": 1.25, "balanced": 2, "eco": 4, "final": 0}[mode]
        step = max(base, int(self.last["totalMs"] * SR * budget / 1000))
        if not force and (length < MIN_DECODE or length - self.last_decode_len < step):
            return
        if force and length == self.last_decode_len:
            return
        self.preview = self._decode_fragment(self.buf)
        self.last_decode_len = length

    def text(self) -> str:
        return join_text(self.committed, self.preview)

    def state(self) -> dict:
        audio_s = self.total_samples / SR
        infer_s = self.last.get("inferenceMs", 0.0) / 1000.0
        return {
            "text": self.text(),
            "committed": self.committed,
            "preview": self.preview,
            "audioSeconds": round(audio_s, 2),
            "inferenceMs": self.last.get("inferenceMs", 0.0),
            "rtf": round(infer_s / audio_s, 4) if audio_s > 0 and infer_s > 0 else None,
            "decodes": self.decodes,
            "engine": self.engine.info(),
        }

    def start(self) -> dict:
        self.buf = np.empty(0, dtype=np.float32)
        self.committed = ""
        self.preview = ""
        self.last_decode_len = 0
        self.last_window = None
        self.reason = "no_signal"
        self.total_samples = 0
        self.decodes = 0
        self.last = {"inferenceMs": 0.0, "totalMs": 0.0}
        self.closed = False
        return self.state()

    def add_pcm16(self, pcm: bytes, force: bool = False) -> dict:
        if self.closed:
            raise EngineError("session_closed", "Dictation session is already closed.")
        if len(pcm) % 2 != 0:
            raise EngineError("invalid_audio", "PCM16 payload has an odd byte count.")
        samples = np.frombuffer(pcm, dtype="<i2").astype(np.float32) / 32768.0
        if len(samples):
            self._commit_overflow(len(samples))
            self.buf = np.concatenate((self.buf, samples))
            self.total_samples += len(samples)
        self._refresh_preview(force)
        return self.state()

    def finish(self) -> dict:
        self._refresh_preview(True)
        result = self.state()
        if not result["text"]:
            result["reason"] = self.reason
        self.closed = True
        self.buf = np.empty(0, dtype=np.float32)
        return result

    def cancel(self) -> None:
        self.closed = True
        self.buf = np.empty(0, dtype=np.float32)
        self.committed = ""
        self.preview = ""


class Worker:
    def __init__(self, model_dir: Path, provider: str):
        self.model_dir = model_dir
        self.provider = provider
        self.engine: GigaEngine | None = None
        self.session: Session | None = None

    def ensure_engine(self) -> GigaEngine:
        if self.engine is None:
            self.engine = GigaEngine(self.model_dir, self.provider)
        return self.engine

    def handle(self, request: dict) -> dict:
        cmd = request.get("cmd")
        if cmd == "start":
            engine = self.ensure_engine()
            self.session = Session(engine)
            state = self.session.state()
            return {"ok": True, **state}
        if cmd == "warm":
            engine = self.ensure_engine()
            return {
                "ok": True,
                "loaded": True,
                "engine": engine.info(),
                "active": self.session is not None and not self.session.closed,
            }
        if cmd == "status":
            return {
                "ok": True,
                "loaded": self.engine is not None,
                "engine": self.engine.info() if self.engine is not None else None,
                "active": self.session is not None and not self.session.closed,
            }
        if cmd == "shutdown":
            if self.session is not None:
                self.session.cancel()
            self.session = None
            return {"ok": True}
        if self.session is None or self.session.closed:
            raise EngineError("no_session", "Start a dictation before sending audio.")
        if cmd == "audio":
            try:
                pcm = base64.b64decode(request.get("pcm", ""), validate=True)
            except Exception as exc:
                raise EngineError("invalid_audio", f"Invalid base64 audio: {exc}") from exc
            state = self.session.add_pcm16(pcm, bool(request.get("force", False)))
            return {"ok": True, **state}
        if cmd == "finish":
            state = self.session.finish()
            self.session = None
            return {"ok": True, **state, "final": True}
        if cmd == "cancel":
            self.session.cancel()
            self.session = None
            return {"ok": True}
        raise EngineError("unknown_command", f"Unknown worker command: {cmd!r}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--provider", choices=("cuda", "cpu", "coreml", "directml"), default="cpu")
    parser.add_argument("--deps")
    args = parser.parse_args()
    sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    worker = Worker(Path(args.model), args.provider)
    for line in sys.stdin:
        if not line.strip():
            continue
        request_id = None
        try:
            request = json.loads(line)
            request_id = request.get("id")
            result = worker.handle(request)
            result["id"] = request_id
            sys.stdout.write(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
            sys.stdout.flush()
            if request.get("cmd") == "shutdown":
                break
        except EngineError as exc:
            response = {"id": request_id, "ok": False, "error": {"code": exc.code, "message": str(exc)}}
            sys.stdout.write(json.dumps(response, ensure_ascii=False, separators=(",", ":")) + "\n")
            sys.stdout.flush()
        except Exception as exc:  # keep the process alive for a retry after a malformed message
            response = {"id": request_id, "ok": False, "error": {"code": "worker_error", "message": "Ошибка распознавания. Проверьте устройство и модель."}}
            sys.stdout.write(json.dumps(response, ensure_ascii=False, separators=(",", ":")) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
