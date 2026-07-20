# 🎬 Proje 3 (E-Ticaret / Auto Scaling) — Video Çekim Planı (~10 dk)

Canlı URL: **http://p4-eticaret-env.eba-dxejzkpn.eu-north-1.elasticbeanstalk.com**
GitHub: **https://github.com/yazzyreformed/bulut-p3-eticaret**

> Bu projenin yıldızı: **AWS ELB + Auto Scaling ile otomatik ölçeklendirme.** Onu vurgula.

---

## 1) Giriş (30 sn)
- "Selman Yasin Zemheri, 23291092. Bu proje, **otomatik ölçeklenen** bir e-ticaret platformu. AWS Elastic Beanstalk üzerinde Load Balancer + Auto Scaling ile çalışıyor."

## 2) Problem (1 dk)
- E-ticaret siteleri kampanya/yoğun saatte ani trafik alır; tek sunucu çöker.
- Çözüm: **yük artınca otomatik yeni sunucu ekle, azalınca kapat** (elastikiyet). Hem erişilebilirlik hem maliyet.

## 3) Kod anlatımı (2.5 dk)
**`server.js`** — göster:
- Node.js **cluster**: 1 ana süreç (yük dengeleyici) + birden çok worker (instance).
- Ana süreç her 2 sn yükü (RPS) ölçer → eşiği aşınca **SCALE UP** (worker ekle), düşünce **SCALE DOWN**.
- Her yanıtta `X-Served-By` başlığı → hangi worker cevapladı (yük dağılımı kanıtı).
- Worker çökerse ana süreç yenisini açar (**self-healing**).
- `.ebextensions/scaling.config` → AWS'de Auto Scaling Group (1-4 EC2) + CloudWatch CPU alarmları.

## 4) AWS'de canlı gösterim (4.5 dk) — EN ÖNEMLİ KISIM
1. **AWS Konsol → Elastic Beanstalk** → `p4-eticaret-env` **Green** göster.
2. **Load Balancer'ı göster:** Konsol → EC2 → **Load Balancers** → ortamın ALB'si.
3. **Auto Scaling Group'u göster:** EC2 → **Auto Scaling Groups** → Min 1 / Max 4 + **Activity/Policies** sekmesinde Scale Up / Scale Down politikaları.
4. **CloudWatch alarmları:** CloudWatch → Alarms → `...High` ve `...Low` (CPU %60/%20).
5. **Canlı site:** URL'yi aç → ürünleri sepete ekle → sipariş tamamla. Sağ üstte **"Aktif sunucu"** sayacını göster.
6. **Ölçeklenmeyi canlı tetikle** (altın kare) — terminalde:
   ```
   cd ~/Documents/projeler/bulut-final/proje4-eticaret
   node loadtest.js http://p4-eticaret-env.eba-dxejzkpn.eu-north-1.elasticbeanstalk.com 100 14
   ```
   → Terminalde "aktif worker: 2 → 4" çıkışını VE tarayıcıdaki sayacın **2'den 4'e** çıkışını göster.
   "Yük binince sistem otomatik ölçekleniyor, bitince geri iniyor — AWS Auto Scaling mantığı."

## 5) Kapanış (30 sn)
- "Özet: Load Balancer istekleri dağıtıyor, Auto Scaling yükü izleyip sunucu sayısını otomatik ayarlıyor. Bulutun elastikiyetini uçtan uca gösterdik."

---
## Çekimden önce hazır sekmeler
- [ ] AWS Konsol: Elastic Beanstalk (Green)
- [ ] AWS Konsol: EC2 → Load Balancers
- [ ] AWS Konsol: EC2 → Auto Scaling Groups (Policies sekmesi)
- [ ] AWS Konsol: CloudWatch → Alarms
- [ ] Canlı site (tarayıcı)
- [ ] Editör: server.js + .ebextensions/scaling.config
- [ ] GitHub repo
- [ ] Terminal (loadtest komutu hazır — bir kez denendi, çalışıyor)
