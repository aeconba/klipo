# Klipo

Linkten video/ses indirme (MP4 / MP3) ve dosya formatı dönüştürme sitesi.
Next.js 15 + shadcn/ui + Tailwind v4.

## Neler var

- **İndir:** YouTube, X, Instagram, TikTok ve yt-dlp'nin desteklediği 1000+ siteden MP4 (4K'ya kadar kalite seçimi) veya MP3 (128–320 kbps).
- **Dönüştür:** Sürükle-bırak, çoklu dosya, yükleme ve işlem ilerleme çubuğu.
  - Video → MP4, WEBM, MKV, MOV, AVI, GIF, MP3, WAV, M4A, OGG, FLAC
  - Ses → MP3, WAV, OGG, FLAC, M4A, AAC, OPUS
  - Görsel → PNG, JPG, WEBP, BMP, GIF, TIFF, ICO, AVIF, PDF
  - Belge (DOCX, ODT, RTF, TXT, HTML…) → PDF, DOCX, ODT, RTF, TXT, HTML, EPUB
  - Tablo (XLSX, XLS, ODS, CSV) → XLSX, ODS, CSV, PDF, HTML
  - Sunum (PPTX, PPT, ODP) → PPTX, ODP, PDF
- Açık/koyu tema, mobil uyumlu. Dosyalar 30 dk sonra sunucudan otomatik silinir.

## Gereksinimler

Sunucuda şu programlar kurulu olmalı:

- [yt-dlp](https://github.com/yt-dlp/yt-dlp): `pip install -U yt-dlp` (sık güncelle, siteler değiştikçe kırılabilir)
- [ffmpeg](https://ffmpeg.org/)
- [LibreOffice](https://www.libreoffice.org/) (belge/tablo/sunum dönüştürme için)

## Çalıştırma

```bash
npm install
npm run dev
```

http://localhost:3000

## Docker ile (önerilen)

```bash
docker build -t klipo .
docker run -p 3000:3000 klipo
```

> Vercel/Netlify gibi serverless ortamlarda çalışmaz (ffmpeg/yt-dlp/LibreOffice ve uzun süren işler gerekir).
> Bir VPS, Railway, Render, Fly.io veya Coolify gibi Docker çalıştırabilen bir yere deploy et.

Ayarlar için `.env.example` dosyasına bak.

## Mimari

- `src/app/api/info`: linkin bilgilerini getirir (başlık, kapak, süre, kaliteler)
- `src/app/api/download`: indirme işini başlatır
- `src/app/api/convert`: dosyayı stream olarak yükler ve dönüştürme işini başlatır
- `src/app/api/jobs/[id]`: iş durumu (ilerleme), `…/file`: hazır dosyayı indirir
- `src/lib/server/*`: yt-dlp, ffmpeg ve LibreOffice sarmalayıcıları, bellek içi iş kuyruğu, iç ağ (SSRF) koruması

## Not

YouTube gibi platformlar sunucu IP'lerinden gelen istekleri bazen "bot değilim" doğrulamasına takar.
Böyle olursa tarayıcından aldığın çerezleri `YTDLP_COOKIES` ile ver.
Yalnızca indirme hakkına sahip olduğun içerikleri indir.
