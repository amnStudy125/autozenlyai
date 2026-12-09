"""Kokoro-82M voice server for AutoZenly (Apache 2.0 model: hexgrad/Kokoro-82M).

Started by the KokoroTTS adapter with the Python of a venv that has `kokoro`, `soundfile` and
`misaki[en]` installed (see scripts/voice-trial/make_samples.py). Reads one JSON request per line
on stdin: {"id", "text", "lang", "voice", "speed", "out"}; writes a WAV file to "out" and answers
one JSON line on stdout: {"id", "ok": true, "samples", "rate"} or {"id", "ok": false, "error"}.
"""

import json
import sys
import warnings

warnings.filterwarnings("ignore")
# Library output (downloads, progress) must not mix with the replies, so it goes to stderr.
reply_stream = sys.stdout
sys.stdout = sys.stderr


def reply(obj):
    reply_stream.write(json.dumps(obj) + "\n")
    reply_stream.flush()


try:
    import numpy as np
    import soundfile as sf
    from kokoro import KPipeline
except Exception as err:  # noqa: BLE001
    reply({"ready": False, "error": f"Kokoro is not installed in this Python: {err}"})
    sys.exit(1)

RATE = 24_000
pipelines = {}


def pipeline(lang):
    if lang not in pipelines:
        pipelines[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
    return pipelines[lang]


reply({"ready": True})
for line in sys.stdin:
    if not line.strip():
        continue
    req = {}
    try:
        req = json.loads(line)
        chunks = [
            np.asarray(r.audio)
            for r in pipeline(req["lang"])(req["text"], voice=req["voice"], speed=req.get("speed", 1))
            if r.audio is not None
        ]
        if not chunks:
            raise RuntimeError("no audio was produced")
        audio = np.concatenate(chunks)
        sf.write(req["out"], audio, RATE, subtype="PCM_16")
        reply({"id": req.get("id"), "ok": True, "samples": int(len(audio)), "rate": RATE})
    except Exception as err:  # noqa: BLE001
        reply({"id": req.get("id"), "ok": False, "error": str(err)})
