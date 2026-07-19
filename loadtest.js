/**
 * Proje 4 - Yuk Testi (Otomatik Olceklendirmeyi tetikler)
 *
 * Sunucuya yogun istek gonderir. Yuk artinca server.js'teki otomatik
 * olceklendirici yeni worker'lar EKLER (scale up). Istek bitince yuk dusunce
 * fazla worker'lar KAPATILIR (scale down) - AWS Auto Scaling gibi.
 *
 * Calistirma:  node loadtest.js
 * Ayni anda server.js'in terminalinde SCALE UP / SCALE DOWN mesajlarini izleyin.
 */

const URL = "http://localhost:5003/api/products";
const SURE_SN = 12;      // toplam yuk suresi
const ES_ZAMANLI = 60;   // ayni anda ucusan istek sayisi

const servedBy = {};
let toplam = 0;

async function birIstek() {
  try {
    const r = await fetch(URL);
    const w = r.headers.get("X-Served-By") || "?";
    servedBy[w] = (servedBy[w] || 0) + 1;
    toplam++;
  } catch (e) { /* yok say */ }
}

async function surekli(bitis) {
  while (Date.now() < bitis) await birIstek();
}

(async () => {
  console.log(`Yuk testi basliyor: ${SURE_SN} sn, ${ES_ZAMANLI} es zamanli istek`);
  console.log("Server terminalinde SCALE UP mesajlarini izleyin...\n");
  const bitis = Date.now() + SURE_SN * 1000;

  // Ilerleme gostergesi
  const t = setInterval(async () => {
    try {
      const r = await fetch("http://localhost:5003/api/scale-info");
      const d = await r.json();
      console.log(`  ... ${toplam} istek gonderildi | aktif worker: ${d.activeWorkers}/${d.maxWorkers}`);
    } catch (e) {}
  }, 2000);

  await Promise.all(Array.from({ length: ES_ZAMANLI }, () => surekli(bitis)));
  clearInterval(t);

  console.log(`\nToplam ${toplam} istek tamamlandi.`);
  console.log("Istekleri karsilayan worker dagilimi (yuk dengeleme kaniti):");
  for (const [w, c] of Object.entries(servedBy).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${w}: ${c} istek`);
  }
  console.log("\nSimdi server terminalinde birkac saniye icinde SCALE DOWN mesajlarini goreceksiniz.");
})();
