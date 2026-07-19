# Proje 4 – E-Ticaret Uygulaması (Otomatik Ölçeklendirme ve Yönetim)

Bulut Bilişim dersi final projesi. **Node.js + Express** ile geliştirilmiş bir
e-ticaret platformudur. En önemli özelliği, **otomatik ölçeklendirme (auto
scaling)** ve **yük dengeleme (load balancing)** yeteneğinin gerçekten çalışır
biçimde gösterilmesidir – bu, AWS Elastic Load Balancer + Auto Scaling Group'un
küçük ölçekli bir uygulamasıdır.

## Öne çıkan özellik: Otomatik Ölçeklendirme
Uygulama Node.js `cluster` modülü ile birden fazla **worker (sunucu instance)**
çalıştırır. Ana süreç yükü sürekli ölçer:
- **Yük artınca** → yeni worker ekler (SCALE UP), en fazla 6 instance
- **Yük azalınca** → fazla worker'ı kapatır (SCALE DOWN), en az 2 instance
- Gelen istekler worker'lar arasında otomatik dağıtılır (load balancing)
- Bir worker çökerse ana süreç yenisini başlatır (self-healing)

## Kullanılan teknolojiler
- **Backend:** Node.js + Express 5
- **Veritabanı:** SQLite (`node:sqlite`, yerleşik) – siparişler
- **Ölçeklendirme:** Node.js `cluster` (çok instance + yük dengeleme)
- **Frontend:** HTML/CSS/JS (ürün grid, sepet, ödeme)
- **Bulut hedefi:** AWS EC2 + ELB + Auto Scaling + RDS (bkz. [RAPOR.md](RAPOR.md))

## Çalıştırma
```bash
npm install
node server.js        # http://localhost:5003
```

### Otomatik ölçeklendirmeyi görmek için
Ayrı bir terminalde yük testini çalıştırın ve `server.js` terminalindeki
**SCALE UP / SCALE DOWN** mesajlarını izleyin:
```bash
node loadtest.js
```
Ana sayfadaki başlıkta "Aktif sunucu (instance): X / 6" değerinin yük altında
arttığını, yük bitince azaldığını canlı görebilirsiniz.

## API
| Endpoint | Açıklama |
|----------|----------|
| `GET /api/products` | Ürün listesi |
| `POST /api/checkout` | Sipariş oluştur (SQLite'a kaydeder) |
| `GET /api/orders` | Son siparişler |
| `GET /api/scale-info` | Aktif worker sayısı + isteği karşılayan instance |
| `GET /health` | Sağlık kontrolü (load balancer için) |

Her yanıtta `X-Served-By: worker-<pid>` başlığı bulunur; bu, isteğin hangi
instance tarafından karşılandığını (yük dengeleme kanıtı) gösterir.

## Dosyalar
```
server.js       Express uygulaması + cluster + otomatik ölçeklendirici
loadtest.js     Ölçeklendirmeyi tetikleyen yük testi
data/products.js Ürün kataloğu
public/index.html Mağaza arayüzü (ürünler, sepet, ödeme)
RAPOR.md        Detaylı proje raporu (AWS ölçeklendirme mimarisi)
```
