"""data.js içindeki tüm kelime/cümleler için doğal sesli mp3 dosyaları üretir.
Kullanım: python gen_audio.py   (var olan dosyaları atlar, --force ile yeniden üretir)
"""
import asyncio, json, os, sys
import edge_tts
from trim_audio import trim

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "audio")
VOICE = {"en": "en-US-AnaNeural", "tr": "tr-TR-EmelNeural"}
RATE = {"en": "-15%", "tr": "-10%"}
TR_LONG = "-6%"   # Türkçe uzun cümleler (2 kelimeden fazla) biraz daha akıcı


def rate_for(lang, text):
    return TR_LONG if lang == "tr" and len(text.split()) > 2 else RATE[lang]
PITCH = {"en": "+0Hz", "tr": "+0Hz"}

raw = open(os.path.join(ROOT, "data.js"), encoding="utf-8").read()
data = json.loads(raw.split("=", 1)[1].strip().rstrip(";"))

jobs = {}
for u in data["units"]:
    jobs[f"u_{u['id']}_en"] = ("en", u["en"])
    jobs[f"u_{u['id']}_tr"] = ("tr", u["tr"])
    for w in u["words"]:
        jobs[f"w_{w['id']}_en"] = ("en", w["en"])
        jobs[f"w_{w['id']}_tr"] = ("tr", w["tr"])
        if w.get("s"):
            jobs[f"s_{w['id']}"] = ("en", w["s"])
for pid, p in data["phrases"].items():
    jobs[pid] = (p["lang"], p["text"])

force = "--force" in sys.argv
os.makedirs(OUT, exist_ok=True)
sem = asyncio.Semaphore(6)


async def make(name, lang, text):
    path = os.path.join(OUT, name + ".mp3")
    if os.path.exists(path) and not force:
        return True
    async with sem:
        for attempt in range(4):
            try:
                c = edge_tts.Communicate(text, VOICE[lang], rate=rate_for(lang, text), pitch=PITCH[lang])
                await c.save(path)
                if os.path.getsize(path) > 500:
                    trim(path)
                    return True
            except Exception as e:  # noqa
                await asyncio.sleep(1.5 * (attempt + 1))
        print("HATA:", name, text)
        return False


async def main():
    res = await asyncio.gather(*(make(n, l, t) for n, (l, t) in jobs.items()))
    print(f"{sum(res)}/{len(res)} ses dosyası hazır")
    json.dump(sorted(n + ".mp3" for n in jobs), open(os.path.join(ROOT, "audio_list.json"), "w"))

asyncio.run(main())
