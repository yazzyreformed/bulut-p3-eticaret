# PROJE 4 – E-TİCARET UYGULAMASI (OTOMATİK ÖLÇEKLENDİRME VE YÖNETİM)
### Bulut Bilişim Dersi – Final Proje Raporu

**Öğrenci:** Yasin Zemheri
**Konu:** Otomatik ölçeklenen ve yük dengeleyen bir e-ticaret platformu

---

## 1. Giriş ve Amaç

E-ticaret siteleri, kampanya ve yoğun saatlerde ani trafik artışlarıyla karşılaşır.
Tek bir sunucu bu yükü kaldıramaz; sistem yavaşlar veya çöker. Çözüm, bulut
bilişimin en temel özelliği olan **otomatik ölçeklendirmedir (auto scaling)**:
yük arttıkça yeni sunucular (instance) devreye girer, yük azalınca kapanır. Böylece
hem performans korunur hem de maliyet optimize edilir.

Bu projenin amacı, çalışan bir e-ticaret uygulaması geliştirmek ve **otomatik
ölçeklendirme + yük dengeleme** mekanizmasını gerçekten çalışır biçimde göstermektir.

---

## 2. Kullanılan Teknolojiler

| Katman | Teknoloji |
|--------|-----------|
| Backend | Node.js + Express 5 |
| Ölçeklendirme | Node.js `cluster` modülü (çok instance) |
| Veritabanı | SQLite (`node:sqlite`) – sipariş kayıtları |
| Frontend | HTML + CSS + JavaScript |
| Bulut hedefi | AWS EC2, Elastic Load Balancer, Auto Scaling, RDS |

---

## 3. Uygulama Özellikleri

**E-ticaret tarafı:**
- 10 ürünlük katalog (elektronik, ev, giyim, aksesuar)
- Sepete ekleme / çıkarma, canlı toplam hesaplama
- Sipariş tamamlama → sipariş SQLite veritabanına kaydedilir
- Sipariş numarası ve tutar ile onay

**Ölçeklendirme / yönetim tarafı:**
- Çok instance'lı çalışma (Node.js cluster)
- Otomatik ölçeklendirme (yüke göre worker ekle/çıkar)
- Yük dengeleme (istekler instance'lar arasında dağıtılır)
- Self-healing (çöken worker otomatik yeniden başlatılır)
- Sağlık kontrolü endpoint'i (`/health`)

---

## 4. Otomatik Ölçeklendirme Nasıl Çalışıyor?

Uygulamada bir **ana süreç (primary)** ve birden fazla **worker (sunucu instance)**
vardır. Ana süreç doğrudan istek karşılamaz; işi yük dengeleme ve ölçeklendirmedir.

```
                 ┌──────────────────────────────────────────────┐
                 │            ANA SÜREÇ (Load Balancer)          │
   İstekler ───▶ │   • İstekleri worker'lara dağıtır             │
                 │   • Her 2 sn toplam yükü (RPS) ölçer          │
                 │   • Yük yüksek → worker EKLE (max 6)          │
                 │   • Yük düşük → worker ÇIKAR (min 2)          │
                 └───────┬───────────┬───────────┬──────────────┘
                         ▼           ▼           ▼
                    ┌────────┐  ┌────────┐  ┌────────┐
                    │worker 1│  │worker 2│  │worker 3│  ...  (Express + SQLite)
                    └────────┘  └────────┘  └────────┘
```

**Ölçeklendirme kuralları (`server.js`):**
- Her worker aldığı istek sayısını her saniye ana sürece bildirir.
- Ana süreç toplam RPS'i (saniyedeki istek) hesaplar.
- Worker başına RPS **25'i aşarsa** → yeni worker eklenir (SCALE UP).
- Worker başına RPS **5'in altına düşerse** → bir worker kapatılır (SCALE DOWN).
- Instance sayısı her zaman **2 (min) – 6 (max)** aralığında tutulur.

### Gerçek test çıktısı
`loadtest.js` ile yük uygulandığında ana sürecin ürettiği loglar:
```
[SCALE UP ⬆]  RPS=506   -> 3 worker
[SCALE UP ⬆]  RPS=37325 -> 4 worker
[SCALE UP ⬆]  RPS=24600 -> 5 worker
[SCALE UP ⬆]  RPS=20579 -> 6 worker      (maksimuma ulaşıldı)
... yük bitti ...
[SCALE DOWN ⬇] RPS=0 -> 5 worker
[SCALE DOWN ⬇] RPS=0 -> 4 worker
[SCALE DOWN ⬇] RPS=0 -> 3 worker         (minimuma doğru iniyor)
```

### Yük dengeleme kanıtı
Yük testinde ~307.000 istek iki worker arasında neredeyse eşit dağıtıldı
(~197.000 / ~109.000). Her yanıttaki `X-Served-By` başlığı isteği hangi
instance'ın karşıladığını gösterir.

---

## 5. Bulut Mimarisi (AWS)

Bu projede ölçeklendirme Node.js `cluster` ile **tek makinede** simüle edildi.
AWS'de ise aynı mantık **birden fazla fiziksel/sanal sunucu (EC2)** üzerinde çalışır:

| Proje bileşeni | AWS servisi |
|----------------|-------------|
| Ana süreç (yük dağıtımı) | **Elastic Load Balancer (ELB/ALB)** |
| Worker instance'ları | **EC2 örnekleri** (Auto Scaling Group içinde) |
| Otomatik ölçeklendirme kuralı | **Auto Scaling Group + CloudWatch alarmları** |
| Sipariş veritabanı (SQLite) | **Amazon RDS (MySQL/PostgreSQL)** |
| Statik dosyalar (frontend) | **S3 + CloudFront (CDN)** |
| Sağlık kontrolü (`/health`) | **ELB Health Check** |
| İzleme / metrik | **CloudWatch** |

### AWS ölçeklendirme akışı
```
Kullanıcı ──▶ Application Load Balancer ──▶ Auto Scaling Group
                                              ├─ EC2 #1 (Express)
                                              ├─ EC2 #2 (Express)
                                              └─ EC2 #N ...  ──▶ Amazon RDS
                                                    ▲
                          CloudWatch (CPU > %70)  ──┘  yeni EC2 başlat (scale up)
```

CloudWatch, EC2'lerin CPU kullanımını izler; eşik aşılınca Auto Scaling Group'a
yeni instance başlatmasını, yük düşünce kapatmasını söyler. Projedeki "RPS ölç →
worker ekle/çıkar" mantığı bunun birebir küçük karşılığıdır.

---

## 6. Güvenlik ve Yönetim Notları
- Sipariş verileri merkezi bir veritabanında tutulur (üretimde RDS + yedekleme).
- `/health` endpoint'i sayesinde sağlıksız instance'lar yük dengeleyici tarafından
  devre dışı bırakılır.
- Statik içerik CDN'den (CloudFront) sunularak sunucu yükü azaltılır.
- HTTPS/TLS ve WAF (Web Application Firewall) üretim ortamında eklenmelidir.

---

## 7. Sonuç

Proje, bir e-ticaret uygulamasının hem işlevsel (ürün, sepet, sipariş) hem de
bulut altyapısı (otomatik ölçeklendirme, yük dengeleme, self-healing) tarafını
uçtan uca, **gerçekten çalışır** biçimde gösterdi. Yük testinde sistemin 2'den
6 instance'a otomatik ölçeklendiği ve yük bitince geri indiği kanıtlandı. Bu
mimari, AWS EC2 + ELB + Auto Scaling + RDS yapısına doğrudan taşınabilir.

---

## 8. Kaynaklar
- Node.js cluster dokümantasyonu: https://nodejs.org/api/cluster.html
- Express: https://expressjs.com
- AWS Auto Scaling: https://docs.aws.amazon.com/autoscaling
- AWS Elastic Load Balancing: https://docs.aws.amazon.com/elasticloadbalancing
