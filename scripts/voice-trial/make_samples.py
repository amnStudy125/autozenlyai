"""VQ2 voice trial: renders the same 3 short scripts with free Kokoro-82M voices (Apache 2.0).

Setup (once, outside the repo):
  brew install espeak-ng
  uv venv --python 3.11 ~/autozenly-tts/.venv
  uv pip install --python ~/autozenly-tts/.venv/bin/python kokoro soundfile "misaki[en]"
Run:
  ~/autozenly-tts/.venv/bin/python scripts/voice-trial/make_samples.py
Writes projects/_vq2-voices/*.mp3 and timings.md. The model downloads from hexgrad/Kokoro-82M on first run.
"""

import subprocess
import time
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro import KPipeline

OUT = Path(__file__).resolve().parents[2] / "projects" / "_vq2-voices"
RATE = 24_000

SCRIPTS = {
    "hindi": (
        "क्या आपने कभी सोचा है कि आसमान नीला क्यों दिखता है? सूरज की रोशनी में सारे रंग होते हैं। "
        "जब यह रोशनी हवा से टकराती है, तो नीला रंग सबसे ज़्यादा बिखरता है। "
        "इसीलिए दिन में हमें आसमान नीला दिखाई देता है।"
    ),
    "hinglish": (
        "Compound interest ka matlab hai ki aapka paisa bhi paisa kamata hai. "
        "Maan lijiye aapne das hazaar rupaye invest kiye, aur har saal das percent return mila. "
        "Agle saal aapko interest sirf das hazaar par nahi, balki interest par bhi milega. "
        "Isiliye jaldi invest karna itna important hai."
    ),
    # The same Hinglish lines written in Devanagari: Kokoro's Hindi voices read Roman Hindi with
    # English spelling rules ("hai" sounds like "high"), so this tests the likely fix.
    "hinglish-devanagari": (
        "कंपाउंड इंटरेस्ट का मतलब है कि आपका पैसा भी पैसा कमाता है। "
        "मान लीजिए आपने दस हज़ार रुपये इन्वेस्ट किए, और हर साल दस परसेंट रिटर्न मिला। "
        "अगले साल आपको इंटरेस्ट सिर्फ़ दस हज़ार पर नहीं, बल्कि इंटरेस्ट पर भी मिलेगा। "
        "इसीलिए जल्दी इन्वेस्ट करना इतना इम्पॉर्टेंट है।"
    ),
    "english": (
        "Photosynthesis is how plants make their own food. "
        "Leaves catch sunlight and use it to turn water and carbon dioxide into sugar. "
        "As a bonus, they release oxygen, the air we breathe. "
        "So every green leaf is a tiny solar-powered kitchen."
    ),
}

# (pipeline language, voice): 'h' is Hindi, 'a' is American English.
VOICES = [("h", "hf_alpha"), ("h", "hm_omega")]
EXTRA = {"english": [("a", "af_heart")]}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    pipelines = {lang: KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M") for lang in "ha"}
    rows = []
    for name, text in SCRIPTS.items():
        for lang, voice in VOICES + EXTRA.get(name, []):
            start = time.perf_counter()
            audio = np.concatenate([np.asarray(r.audio) for r in pipelines[lang](text, voice=voice)])
            took = time.perf_counter() - start
            wav = OUT / f"{name}-kokoro-{voice}.wav"
            sf.write(wav, audio, RATE)
            mp3 = wav.with_suffix(".mp3")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-b:a", "128k", mp3], check=True)
            wav.unlink()
            rows.append((mp3.name, len(audio) / RATE, took))
            print(f"{mp3.name}: {len(audio) / RATE:.1f} s of audio in {took:.1f} s")
    lines = ["| File | Audio length (s) | Time to generate (s) |", "| --- | --- | --- |"]
    lines += [f"| {f} | {a:.1f} | {t:.1f} |" for f, a, t in rows]
    (OUT / "timings.md").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
