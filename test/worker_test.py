"""Signal and session regressions. Runs with the same NumPy as the plugin."""
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "runtime"))
if len(sys.argv) > 1:
    sys.path.insert(0, sys.argv.pop(1))

import worker as w
import numpy as np


def pcm(samples):
    return np.clip(np.rint(samples * 32768), -32768, 32767).astype("<i2").tobytes()


def voiced():
    # Two vowel-like bursts with harmonic structure and changing pitch.
    t = np.arange(w.SR) / w.SR
    phase = 2 * np.pi * (150 * t + 36 * t ** 2)
    return (np.sin(phase) + 0.6 * np.sin(3 * phase) + 0.4 * np.sin(6 * phase)) * (
        np.exp(-((t - 0.3) / 0.08) ** 2) + np.exp(-((t - 0.6) / 0.09) ** 2))


class GuessingEngine:
    def __init__(self):
        self.calls = 0

    def info(self):
        return {}

    def decode(self, audio):
        self.calls += 1
        return "Guess.", {"inferenceMs": 10, "totalMs": 10}


class SpeechTests(unittest.TestCase):
    def test_no_guess_on_silence_or_noise_in_any_mode(self):
        rng = np.random.default_rng(123)
        t = np.arange(2 * w.SR) / w.SR
        noise = rng.normal(0, .02, len(t))
        for reason, audio in (
            ("no_signal", np.zeros(len(t))), ("no_signal", np.full(len(t), .12)),
            ("too_quiet", voiced() * .0001), ("unclear", noise),
            ("unclear", np.convolve(noise, np.ones(16) / 16, mode="same")),
            ("unclear", noise * np.sin(12 * t)), ("unclear", np.sin(t * 880 * np.pi) * .02),
            ("unclear", np.sign(np.sin(t * 400 * np.pi)) * (t > .4)),
            ("unclear", (t == 0.5) * .95), ("unclear", noise * ((t * 4) % 1 < .09)),
            ("unclear", noise[:w.SR] + .003 * voiced()),
        ):
            for mode in ("live", "balanced", "eco", "final"):
                with self.subTest(mode=mode, reason=reason), patch.dict(os.environ, GIGAAM_PREVIEW=mode):
                    engine = GuessingEngine()
                    session = w.Session(engine)
                    for part in np.array_split(audio, 7):
                        self.assertEqual(session.add_pcm16(pcm(part))["text"], "")
                    result = session.finish()
                    self.assertEqual(result["text"], "")
                    self.assertEqual(result["reason"], reason)
                    self.assertEqual(engine.calls, 0)

    def test_quiet_voice_and_pause_keep_text_without_redecoding_silence(self):
        with patch.dict(os.environ, GIGAAM_PREVIEW="live"):
            engine = GuessingEngine()
            session = w.Session(engine)
            self.assertEqual(session.add_pcm16(pcm(voiced() * .002))["text"], "Guess.")
            session.add_pcm16(bytes(w.SR * 2))
            count = engine.calls
            session.add_pcm16(bytes(w.SR * 2))
            self.assertEqual(session.finish()["text"], "Guess.")
            self.assertEqual(engine.calls, count)
            self.assertEqual(session.start()["text"], "")
            self.assertEqual(session.finish()["reason"], "no_signal")

    def test_long_noise_never_commits_and_a_silent_tail_preserves_real_speech(self):
        with patch.dict(os.environ, GIGAAM_PREVIEW="final"):
            for voice in (True, False):
                engine = GuessingEngine()
                session = w.Session(engine)
                if voice:
                    session.add_pcm16(pcm(voiced() * .04))
                for _ in range(32):
                    session.add_pcm16(bytes(w.SR * 2))
                result = session.finish()
                self.assertEqual(result["text"], "Guess." if voice else "")
                self.assertEqual(engine.calls, int(voice))

    def test_raw_head_must_hear_speech_without_requiring_identical_formatting(self):
        self.assertEqual(w.confirmed_text("Okay.", ""), "")
        self.assertEqual(w.confirmed_text("!", "да"), "")
        self.assertEqual(w.confirmed_text("Да.", "..."), "")
        self.assertEqual(w.confirmed_text("Сделай 5 шагов.", "сделай пять шагов"), "Сделай 5 шагов.")
        self.assertEqual(w.confirmed_text("Yes.", "yes"), "Yes.")
        self.assertEqual(w.confirmed_text("Привет.", None), "Привет.")


if __name__ == "__main__":
    unittest.main()
