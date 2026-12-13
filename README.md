# Robi ile İngilizce

**EN:** A voiced, animated English-learning game for Turkish-speaking children (7+). Runs in the phone browser, installs as a PWA and works offline after the first load. Plain HTML/CSS/JS, no build step, no server, no tracking: progress is stored only in the browser (`localStorage`).

Çocuklar için sesli ve animasyonlu İngilizce öğrenme oyunu. Telefonda Chrome'dan açılır, "Ana ekrana ekle" ile uygulama gibi kurulur, ilk yüklemeden sonra internetsiz çalışır.

<img src="ekran.png" width="280" alt="Robi açılış ekranı">

## İçerik

- **17 ünite, 162 kelime:** Merhaba, Renkler, Sayılar, Hayvanlar, Yiyecek, Aile, Vücudum, Okul, Oyuncaklar, Şekiller, Hava ve Doğa, Giysiler, Duygular, Hareketler, Taşıtlar, Evim, Meslekler
- Her kelime için İngilizce ses + Türkçe karşılık + örnek cümle ("This is a cat.")
- **Oyunlar:** Öğren, Eşleştir, Sınav, Karışık Tekrar
- **Oyun Odası:** Harf Bulmaca, Kelime Avı, Robi'yi Besle, Labirent, Ne Kayboldu?
- Yıldızlar, çıkartma koleksiyonu, günlük seri, konuşan robot Robi
- **Ebeveyn paneli** (çarpma işlemiyle korunur): çocuğun adı, süre sınırı, ses, kilitler, ilerleme, zorlandığı kelimeler
- Mola ekranında çarpım tablosu

## Kurulum

Ses dosyaları depoda **yok**: Microsoft Edge'in sinir ağı sesleriyle (`edge-tts`) üretiliyor ve bu çıktının yeniden dağıtımı açıkça izinli olmadığı için her kullanıcı kendisi üretir.

```bash
pip install edge-tts miniaudio lameenc
python gen_audio.py     # kelime, cümle ve yönerge sesleri (~535 dosya, internet gerekir)
python gen_names.py     # "Merhaba, <ad>!" selamları (data.js > greetNames)
python gen_names.py Ayşe Zeynep   # listeye yeni ad ekler
```

Sesler olmadan da uygulama açılır, yalnız sessiz çalışır.

## Çalıştırma

```bash
python -m http.server 8123 --bind 127.0.0.1
```

Sonra `http://localhost:8123`. Telefona kurmak için klasörü HTTPS veren bir statik siteye (GitHub Pages, Netlify, Cloudflare Pages) yükleyin, Chrome'da açın, menüden **Uygulamayı yükle**.

## Yeni kelime eklemek

1. `data.js` içine kelimeyi ekleyin (`id`, `en`, `tr`, `emoji`, isteğe bağlı `s` = örnek cümle).
2. `python gen_audio.py` (yalnız eksik sesleri üretir, sessizliği `trim_audio.py` kırpar).
3. `sw.js` içindeki `VERSION` değerini artırın.

## Dosyalar

| Dosya | Görev |
|---|---|
| `index.html`, `style.css`, `app.js` | uygulama |
| `data.js` | üniteler, kelimeler, cümleler, çıkartmalar, selam adları |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA, internetsiz çalışma |
| `gen_audio.py`, `gen_names.py`, `trim_audio.py` | ses üretme ve kırpma |

## Durum

Çalışır durumda, kişisel bir proje. Test paketi yok. Sesler: İngilizce `en-US-AnaNeural`, Türkçe `tr-TR-EmelNeural`.
