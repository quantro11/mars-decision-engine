# The Ignorance Atlas / Bilinmezlik Haritası — Mimari Notu (Hafta 0–4 iskeleti)

Durum: **araştırma aracı**. Operasyonel karar destek sistemi değildir. Karar yetkisi ve sorumluluğu kullanıcıdadır.

## Tez

Geleneksel haritalar yalnızca `KNOWN` alanları gösterir. Bu modül bilgi boşluklarını birinci sınıf
harita katmanı yapar. Her hücre Rumsfeld matrisinden üç durumdan birini taşır:

| Durum | Kod | Anlamı | Görsel |
|---|---|---|---|
| `KNOWN` | 0 | ölçüm var | yeşil |
| `KNOWN_UNKNOWN` | 1 | veri olmadığını biliyoruz | koyu/amber |
| `UNKNOWN_UNKNOWN` | 2 | veri olmadığını da bilmiyoruz | siyah leke |

Bilinmezlik skoru `[0, 0.5, 1]` ölçeğinde tanımlıdır (ölçüm değil, skala tanımı).

## Modüller ve sorumluluklar

- `web/ignorance.js` — saf çekirdek, DOM yok. `buildAtlas` (deterministik siyah leke üreteci),
  `coverage` (oranlar + Wilson %95 bandı), `observe` (siyah→amber→yeşil geçişi),
  `nextTargets` (en bilinmez hücre önce; deterministik sıralama), `narrative` (demo altyazısı).
  İstatistik ve RNG için mevcut `SCORING.wilson95CI` ve `SCORING.mulberry32` yeniden kullanılır.
- `web/astar.js` — geriye uyumlu iki opsiyon eklendi:
  - `opts.unknownCost` (varsayılan 0): `L.unknown` katmanındaki bilinmezlik için traversal cezası.
    Negatif değerler A* admissible olmayacağı için 0'a kırpılır.
  - `opts.seekUnknown` (varsayılan false): hedefi en yüksek bilinmezlik hücresine kaydırır.
    `L.unknown` verilmediğinde hiçbir etkisi yoktur.
- `tests/ignorance.test.js` — `node tests/ignorance.test.js` ile çalışır, ağ/DOM kullanmaz.
- `web/index.html` — `scoring.js` sonrasında `ignorance.js` yüklenir.
- `web/app.js` — `window.MDE.runIgnoranceDemo()`; `?demo=ignorance` ile konsolda kapsama eğrisi.

## Doğrulama komutları

```bash
node tests/ignorance.test.js     # yeni çekirdek
node tests/scoring.test.js       # A* regression (yavaş, ~2 dk)
```

## Savunulabilir iddia ( ŞARTLI )

> "İlk açık kaynaklı bilinmezlik-haritalı karar destek sistemi."

Bu iddia **koşulludur**: HOT "blank spots", Missing Maps (2014) ve Noto "land-knowledge gap"
kavramları literatürde mevcuttur. Ürünleştirme öncesi dar iddia korunmalı; "dünyada ilk" denmemelidir.

## Yasaklı ifadeler (kaynaksız / sertifika iddiası)

`hayat kurtarır` · `operasyonel` · `sertifikalı` · `NASA onaylı` · `TRL-8` · `INSARAG compatible` ·
`Eurocode 7 uyumlu` · `UN OCHA onaylı` — bunlar ya doğrulanmamıştır ya da yanlıştır; bu modülde
ve demo metinlerinde kullanılamaz.

## 4 haftalık yol (iskelet sonrası)

1. Hafta 1: gerçek afet verisiyle `L.unknown` katmanı üretimi (taranmış/taranmamış hücre ayrımı).
2. Hafta 2: `nextTargets` + A* `seekUnknown` ile dron görev sırası; Gazebo/Gazebo-classic sanal uçuş.
3. Hafta 3: güven bandının kalibrasyonu — bilinen arama alanlarında tekrar oynatma (replay) + Brier skoru.
4. Hafta 4: 90 saniyelik kayıt + yanlışlanabilirlik panosu (falsifier: "X hücre gözlenince band daralmazsa model geçersiz").
