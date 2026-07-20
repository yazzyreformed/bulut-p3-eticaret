# Proje 3 – E-Ticaret Uygulaması (Otomatik Ölçeklendirme ve Yönetim)

Bulut Bilişim dersi final projesi. **Node.js + Express** ile geliştirilmiş bir
e-ticaret platformudur. En önemli özelliği, **otomatik ölçeklendirme (auto
scaling)** ve **yük dengeleme (load balancing)** yeteneğinin **AWS üzerinde
gerçekten çalışır** biçimde gösterilmesidir.

> 🌐 **Canlı (AWS Elastic Beanstalk):**
> http://p4-eticaret-env.eba-dxejzkpn.eu-north-1.elasticbeanstalk.com
> (Bölge: eu-north-1 / Stockholm)

## Öne çıkan özellik: İki katmanlı otomatik ölçeklendirme
1. **Uygulama içi (cluster):** Node.js `cluster` modülü tek EC2 örneği içinde
   birden fazla **worker** çalıştırır. Ana süreç yükü (RPS) ölçer:
   - Yük artınca yeni worker ekler (**SCALE UP**), yük azalınca kapatır (**SCALE DOWN**)
   - İstekler worker'lar arasında dağıtılır; her yanıtta `X-Served-By` başlığı
   - Worker çökerse ana süreç yenisini başlatır (**self-healing**)
2. **Altyapı (AWS):** Elastic Beanstalk `.ebextensions/scaling.config` ile
   **Application Load Balancer + Auto Scaling Group (1–4 EC2)** kurar; CloudWatch
   CPU alarmları %60'ı aşınca yeni EC2 ekler, %20'nin altına düşünce kapatır.

## Kullanılan teknolojiler
- **Backend:** Node.js + Express 5
- **Veritabanı:** SQLite (`node:sqlite`) – siparişler (eski Node'da belleğe düşen güvenli fallback)
- **Ölçeklendirme:** Node.js `cluster` + AWS Auto Scaling Group
- **Bulut:** AWS Elastic Beanstalk, Application Load Balancer, Auto Scaling, CloudWatch
- **Frontend:** HTML/CSS/JS (ürün grid, sepet, ödeme)

## AWS'ye dağıtım
```bash
eb init -p node.js proje4-eticaret --region eu-north-1
eb create p4-eticaret-env      # ALB + Auto Scaling otomatik kurulur
eb open
```
Dağıtım dosyaları: `Procfile`, `package.json` (start script), `.ebextensions/scaling.config`.
Uygulama `process.env.PORT`'u kullanır (Beanstalk uyumu). Detaylı adımlar: kök
`AWS-DEPLOY-REHBERI.md`.

## Yerel çalıştırma
```bash
npm install
node server.js        # http://localhost:5003
```

## Otomatik ölçeklendirmeyi görmek (yerel veya AWS)
Ayrı bir terminalde yük testini çalıştırın; sağ üstteki "Aktif sunucu" sayacının
yük altında arttığını izleyin:
```bash
node loadtest.js                                   # yerel (localhost:5003)
node loadtest.js <AWS-URL> 100 14                  # canlı AWS'ye yük
```
(2. ve 3. argüman: eş zamanlı istek sayısı ve süre.)

## API
| Endpoint | Açıklama |
|----------|----------|
| `GET /api/products` | Ürün listesi |
| `POST /api/checkout` | Sipariş oluştur |
| `GET /api/orders` | Son siparişler |
| `GET /api/scale-info` | Aktif worker sayısı + isteği karşılayan instance |
| `GET /health` | Sağlık kontrolü (load balancer için) |

Her yanıtta `X-Served-By: worker-<pid>` başlığı bulunur (yük dengeleme kanıtı).

## Dosyalar
```
server.js                    Express + cluster + otomatik ölçeklendirici
loadtest.js                  Yük testi (yerel veya AWS URL'ye)
.ebextensions/scaling.config AWS ALB + Auto Scaling Group + CloudWatch ayarı
Procfile                     Beanstalk çalıştırma girişi
data/products.js             Ürün kataloğu
public/index.html            Mağaza arayüzü
RAPOR.md                     Detaylı proje raporu
VIDEO-SCRIPT-ETICARET.md     Video çekim planı
```
