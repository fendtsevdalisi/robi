"""data.js içindeki greetNames için "Merhaba, <ad>!" sesleri üretir (audio/g_<ad>.mp3).
Kullanım: python gen_names.py [Ad1 Ad2 ...]   (adlar verilirse data.js listesine de eklenir)
"""
import asyncio, json, os, sys
import edge_tts
from trim_audio import trim

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "audio")
raw = open(os.path.join(ROOT, "data.js"), encoding="utf-8").read()
head, body = raw.split("=", 1)
data = json.loads(body.strip().rstrip(";"))


def slug(s):
    s = "".join(s.strip().split()).replace("İ", "i").replace("I", "ı").lower()
    for a, b in zip("çğıöşü", "cgiosu"):
        s = s.replace(a, b)
    return "".join(c for c in s if "a" <= c <= "z")


extra = [a for a in sys.argv[1:] if a not in data["greetNames"]]
if extra:
    data["greetNames"] += extra
    open(os.path.join(ROOT, "data.js"), "w", encoding="utf-8").write(head + "= " + json.dumps(data, ensure_ascii=False, indent=1) + ";\n")

sem = asyncio.Semaphore(5)


async def make(name):
    path = os.path.join(OUT, f"g_{slug(name)}.mp3")
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return True
    async with sem:
        for attempt in range(5):
            try:
                await edge_tts.Communicate(f"Merhaba, {name}!", "tr-TR-EmelNeural", rate="-10%").save(path)
                if os.path.getsize(path) > 500:
                    trim(path)
                    return True
            except Exception:
                await asyncio.sleep(1.5 * (attempt + 1))
        print("HATA:", name)
        return False


async def main():
    res = await asyncio.gather(*(make(n) for n in data["greetNames"]))
    print(f"{sum(res)}/{len(res)} isim sesi hazır")
    lp = os.path.join(ROOT, "audio_list.json")
    lst = set(json.load(open(lp)))
    lst |= {f for f in os.listdir(OUT) if f.startswith("g_") and f.endswith(".mp3")}
    json.dump(sorted(lst), open(lp, "w"))

asyncio.run(main())
