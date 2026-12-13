"""Ses dosyalarının başındaki/sonundaki sessizliği kırpar (edge-tts her dosyaya ~1 sn boşluk ekliyor).
Kullanım: python trim_audio.py  (audio/ içindeki tüm mp3'leri işler; tekrar çalıştırmak zararsızdır)
"""
import os, sys, array
import miniaudio, lameenc

ROOT = os.path.dirname(os.path.abspath(__file__))
AUDIO = os.path.join(ROOT, "audio")
THRESH = 350        # 16-bit genlik eşiği (~%1)
LEAD = 0.06         # konuşmadan önce bırakılan süre (sn)
TAIL = 0.28         # konuşmadan sonra bırakılan süre (sn)


def trim(path):
    data = open(path, "rb").read()   # (Windows'ta ASCII olmayan yollar için dosyayı bayt olarak okuyoruz)
    sr = miniaudio.mp3_get_info(data).sample_rate
    d = miniaudio.decode(data, nchannels=1, sample_rate=sr, output_format=miniaudio.SampleFormat.SIGNED16)
    pcm = array.array("h", d.samples)
    first = next((i for i, v in enumerate(pcm) if abs(v) > THRESH), None)
    if first is None:
        return False
    last = len(pcm) - 1 - next(i for i, v in enumerate(reversed(pcm)) if abs(v) > THRESH)
    a = max(0, first - int(LEAD * sr))
    b = min(len(pcm), last + int(TAIL * sr))
    seg = pcm[a:b]
    # kısa yumuşatma (tık sesi olmasın)
    fade = int(0.02 * sr)
    for k in range(min(fade, len(seg))):
        g = k / fade
        seg[k] = int(seg[k] * g)
        seg[len(seg) - 1 - k] = int(seg[len(seg) - 1 - k] * g)
    enc = lameenc.Encoder()
    enc.set_bit_rate(80)
    enc.set_in_sample_rate(sr)
    enc.set_channels(1)
    enc.set_quality(2)
    out = enc.encode(seg.tobytes()) + enc.flush()
    with open(path, "wb") as f:
        f.write(out)
    return True


def trim_all():
    n = 0
    for fn in sorted(os.listdir(AUDIO)):
        if fn.endswith(".mp3"):
            n += bool(trim(os.path.join(AUDIO, fn)))
    return n


if __name__ == "__main__":
    print(trim_all(), "dosya kırpıldı")
