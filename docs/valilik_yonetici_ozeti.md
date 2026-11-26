# T.C. VALİLİĞİ MAKAMINA ARZ EDİLMEK ÜZERE PROJE BRİFİNGİ, LANSMAN AKIŞI VE PİLOT İŞ BİRLİĞİ RAPORU

**Konu:** Martiap Açık Kaynak Karar Destek Omurgası, Deprem/Sel Tatbikat Senaryosu (Mars → Dünya Çift Kullanım) ve Kurumsal Pilot / API İş Birliği Teklifi  
**Hazırlayan:** Martiap Proje Ekibi (5 Kişilik Lise Araştırma ve Geliştirme Takımı)  
**Canlı Sistem Adresi:** [https://martiap.space](https://martiap.space)  
**Açık Kaynak Kod Tabanı:** [https://github.com/quantro11/mars-decision-engine](https://github.com/quantro11/mars-decision-engine)  
**Tarih:** 18 Kasım 2026  

> **⚠ ZORUNLU OPERASYONEL UYARI:** Bu sistemdeki Dünya / afet modülü bir **deprem ve sel tatbikat senaryosu simülasyonudur**. Doğrudan resmi AFAD veya KGM iç ağ verisiyle beslenmemekte; açık kaynaklı **USGS sismik kataloğu, Open-Meteo meteoroloji servisi, OpenStreetMap / OSRM karayolu geometrisi ve Natural Earth 50m** verilerini kullanmaktadır. Üretilen her rota ve yer seçimi çıktısı için **saha doğrulaması zorunludur**.

---

## 1. YÖNETİCİ ÖZETİ VE YARIŞMA DURUMU

Uluslararası uzay ve teknoloji maratonu **NASA Space Apps Challenge** kapsamında geliştirdiğimiz **"Martiap — Gezegenlerarası Karar ve Hayatta Kalma Motoru"** projemizin değerlendirme süreci devam etmektedir:

* **NASA Space Apps Challenge Yarışma Durumu:** **Sonuçlar bekleniyor** *(Resmi küresel ve yerel değerlendirme sonuçları Aralık 2026 / Ocak 2027 döneminde açıklanacaktır)*.

Martiap; Mars'ta insanlı üs ve otonom keşif araçlarının operasyonlarını planlamak üzere geliştirilmiş, sıfır harici çalışma zamanı kütüphanesi bağımlılığıyla çalışan, gerçek NASA/USGS uydu yörünge verilerini işleyen açık kaynaklı bir karar destek yazılımıdır.

Projemizin temel mimari gücü; **aynı matematiksel karar omurgasının (8 kriterli ağırlıklı karar matrisi, çoklu-tehlike A\* rota çözücüsü ve biyoenerjetik tüketim motoru) harita katmanları değiştirildiğinde Dünya'da deprem, sel ve heyelan tatbikat senaryolarında karar destek simülasyonu olarak çalışabilmesidir (Çift Kullanım / Dual-Use).**

---

## 2. MARS'TAN DÜNYA'YA: DEPREM / SEL TATBİKAT SENARYOSU (DUAL-USE OMURGA)

* **Veri Kaynağı Şeffaflığı:** Dünya tatbikat modülü resmi AFAD verisiyle beslenmez; **USGS** (gerçek zamanlı sismik odaklar), **Open-Meteo** (yağış ve rüzgar verisi), **OpenStreetMap / OSRM** (53 ana karayolu koridoru geometrisi) ve **Natural Earth 50m** (2160×1080 kara/deniz maskesi) açık verileri üzerinde çalışır. Her çıktıda **"Saha doğrulaması zorunludur"** bandı yer alır.

### A. Sahra Hastanesi ve Geçici Barınma Yer Seçimi Tatbikat Simülasyonu
* **Sorun:** Afet sonrasında toplanma ve çadır/konteyner alanlarının taşkın yatakları veya yüksek eğimli şevlere kurulması ikincil riskler doğurmaktadır.
* **Martiap Çözümü:** Çok kriterli karar matrisimiz; eğimi $\le 3^\circ$ (ISO 668 konteyner yerleşim eşiği) olan ve sonsuz şev (Eurocode 7) heyelan güvenlik faktörü $FS \ge 1.5$ koşulunu sağlayan aday noktaları sıralar. *(Saha doğrulaması zorunludur.)*

### B. Multimodal (Kara / Deniz / Hava) A\* Tatbikat Rotalaması
* **Sorun:** Fay kırığı, heyelan veya aşırı yağış nedeniyle kapanan karayollarında ve deniz engellerinde tek tip rota çözücüler geçersiz kalmaktadır.
* **Martiap Çözümü:** 2160×1080 kara/deniz bitmaskesi ve 53 OSRM karayolu koridoru üzerinde çalışan A\* motorumuz; kara araçlarının (İKA, 26 tonluk yardım tırı, 4×4 Unimog) su üstünden geçmesini engeller, kapalı yolları baypas eder ve deniz aşırı hedeflerde (örn. Hatay → Cezayir) otomatik olarak **Liman Ro-Ro / Gemi (IMO deniz koridoru)** veya **Hava Köprüsü (A400M / Helikopter)** multimodal geçişini hesaplar. Rotalar **GeoJSON** ve **MAVLink WPL 110** formatında dışa aktarılır. *(Saha doğrulaması zorunludur.)*

### C. Arama-Kurtarma Personeli Biyoenerjetik Modeli (1.0g Pandolf)
* **Martiap Çözümü:** Apollo 14–17 Ay yürüyüşü verileriyle (ortalama 272 W) tutarlılığı doğrulanmış Pandolf metabolik denklemi, 1.0g Dünya yerçekiminde teçhizat yüküne göre saatlik metabolik güç (Watt / kcal) ve su tüketimi tahminini üretir. *(Saha doğrulaması zorunludur.)*

---

## 3. BİLİMSEL DÜRÜSTLÜK, RADYASYON MODELİ VE ROBOTİK MİMARİ

Projemiz hiçbir uydurma veya doğrulanmamış yapay zeka iddiası içermez; tüm fiziksel modeller açık referanslıdır:

1. **Güneş Proton Olayı (SPE) ve Radyasyon Zırhlama Modeli:**
   * Kronik galaktik kozmik ışın (GCR) dozu Gale Krateri'ndeki **Curiosity MSL/RAD** ölçümlerine ($0.64 \pm 0.12\text{ mSv/gün}$, Hassler et al. 2014) sabitlenmiştir.
   * Akut güneş fırtınası zırhlama hesabı, **Ağustos 1972 sınıfı SPE (King 1974 üstel akı uyumu / King fit, NASA Orion CEV tasarım temeli, NASA NTRS 20140000593, $\lambda = 15\text{ g/cm}^2$)** referans senaryosuna dayanır. *(Not: Rüzgar erozyonu eşik sürtünme hızı $u_{*t}$ hesabında ise Iversen & White 1982 / Kok 2012 formülü kullanılmaktadır.)*
2. **İstatistiksel Yörünge Doğrulaması (`tools/validate.js`):**
   * Bugüne kadar Mars'a başarılı iniş yapan 9 gerçek görev aracı kendi enlem kuşağında **90. yüzdelikte** ($p < 0.005$), NASA'nın 39 HLS-2015 keşif bölgesi ise **71. yüzdelikte** ($p < 0.005$) yer almaktadır.
3. **Açık Kaynak Robotik ve Otopilot Arayüzü:**
   * Sistem; ROS 2 (`rclpy`) düğümü veya bağımsız Linux servisi olarak çalışabilen prototip köprü betiklerine (`robotics/mars_decision_ros2_node.py`), CRC-32 telemetri doğrulamasına ve QGroundControl / PX4 / ArduPilot simülasyonlarıyla test edilebilen **MAVLink WPL 110** görev çıktısına sahiptir. *(Bir uçuş kalifikasyonu veya TRL-8 sertifikasyonu iddiası taşımaz; açık kaynaklı araştırma ve simülasyon prototipidir.)*

---

## 4. LANSMAN AKIŞI VE CANLI SAHNE PROTOKOLÜ

Projenin kamuoyu, jüri ve kurum lansmanı aşağıdaki 5 adımlı akışla yürütülür:

1. **T-7 Gün (Gizli Fragment & Waitlist):**
   * Mars ve Dünya üzerindeki kritik kırılma noktalarını gösteren kısa veri fragmanı yayınlanır; pilot kurumlar ve geliştiriciler için bekleme listesi (waitlist) açılır.
2. **T-0 (Canlı 20 Dakikalık Demo — Mars → Dünya Geçişi):**
   * İlk 10 dakikada Mars MOLA/SWIM/TES katmanları üzerinde iniş yeri, 16 km² taktik EVA, Ağustos 1972 sınıfı SPE zırhlama ve 2018 sınıfı toz fırtınası hayatta kalma analizi canlı çalıştırılır.
   * 10. dakikada tek tuşla **Mars'tan Dünya'ya (Deprem/Sel Tatbikat Senaryosu)** geçiş yapılarak aynı matematiksel omurganın USGS + Open-Meteo + OSRM verileriyle kara/deniz/hava lojistik rotası çözdüğü gösterilir.
3. **Açık Kaynak Drop (Open-Source Release):**
   * Sahnede tüm kaynak kodu, doğrulama betikleri (`tools/validate.js`) ve veri işleme hattı MIT lisansı ile herkese açık olarak yayınlanır.
4. **Seyirci Koordinat Testi (Canlı Sahne Doğrulaması):**
   * Salondaki izleyicilerden veya yetkililerden rastgele bir Dünya veya Mars koordinatı (enlem/boylam) alınır; arayüzdeki **"Canlı Sahne: Koordinat Gir & Çalıştır"** kutusuna girilerek sıfır önceden hazırlanmış senaryo ile sahnede anlık olarak koşturulur.
5. **Tek Çağrı (Single CTA): *"Omurgayı Kendi Sahana Getir"*:**
   * Sunum tek bir net davetiye ile kapanır: **"Omurgayı Kendi Sahana Getir — Kurumsal Tatbikat Pilot Daveti & Açık API Başvurusu"**.

---

## 5. KURUMSAL İŞ BİRLİĞİ VE PİLOT DAVETİ ("OMURGAYI KENDİ SAHANA GETİR")

Karar destek omurgamızın ilimizdeki afet hazırlık tatbikatlarında ve gençlik AR-GE çalışmalarında değerlendirilmesi için **tek ve net çağrımızdır**:

* **Tatbikat Pilot Uygulaması & Kendi Katmanını Bağlama (BYO-Layer / API):** Kurumlarımızın kendi yerel CBS katmanlarını (toplanma alanları, yerel yol envanteri, zemin etütleri) açık API şemamız üzerinden motora bağlayarak masaüstü tatbikatlarda test etmesi *(tüm çıktılarda saha doğrulaması zorunludur ilkesiyle)*.
* **Fiziksel İKA / Gezgin Donanım Testi:** MAVLink WPL 110 çıktılarımızın yerel üniversite ve teknoparklardaki otonom kara/hava araçları üzerinde saha tatbikatında denenmesi.

---

*Saygılarımızla arz ederiz.*  
**Martiap Proje Ekibi**
