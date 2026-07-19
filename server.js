/**
 * Proje 4 - E-Ticaret Uygulamasi (Otomatik Olceklendirme ve Yonetim)
 *
 * Bu uygulama, Node.js `cluster` modulu ile birden fazla WORKER (instance) calistirir.
 * Gelen istekler isletim sistemi tarafindan worker'lar arasinda dagitilir
 * (yerlesik yuk dengeleme = AWS Elastic Load Balancer karsiligi).
 *
 * OTOMATIK OLCEKLENDIRME: Ana surec (primary) her 2 saniyede bir toplam istek
 * yukunu (RPS) olcer. Yuk artarsa yeni worker EKLER (scale up), yuk dususe
 * fazla worker'i KAPATIR (scale down). Bu, AWS Auto Scaling Group mantiginin
 * birebir kucuk bir uygulamasidir.
 *
 * Calistirma:  node server.js   ->  http://localhost:5003
 */

const cluster = require("node:cluster");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const DB_PATH = path.join(__dirname, "orders.db");

// --- Olceklendirme parametreleri ---
const MIN_WORKERS = 2;                     // en az instance
const MAX_WORKERS = Math.min(6, os.cpus().length); // en fazla instance
const RPS_UP = 25;    // worker basina bu RPS asilirsa olcekle
const RPS_DOWN = 5;   // worker basina bu RPS'nin altina duserse kucult
const PORT = 5003;

/* =========================================================================
 *  ANA SUREC (PRIMARY) - Yuk dengeleyici + otomatik olceklendirici
 * ========================================================================= */
if (cluster.isPrimary) {
  // Veritabanini SADECE ana surec bir kez kurar (worker'lar arasi kilit yasanmasin).
  const initDb = new DatabaseSync(DB_PATH);
  initDb.exec("PRAGMA journal_mode = WAL");
  initDb.exec(`CREATE TABLE IF NOT EXISTS siparisler(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    musteri TEXT, urunler TEXT, toplam REAL, tarih TEXT)`);
  initDb.close();

  const workerReq = new Map(); // worker.id -> son araliktaki istek sayisi

  function spawn() {
    const w = cluster.fork();
    workerReq.set(w.id, 0);
    w.on("message", (msg) => {
      if (msg && msg.type === "reqcount") {
        workerReq.set(w.id, (workerReq.get(w.id) || 0) + msg.count);
      }
    });
  }

  function broadcastCount() {
    const n = Object.keys(cluster.workers).length;
    for (const id in cluster.workers) {
      const w = cluster.workers[id];
      if (w && w.isConnected()) {
        try { w.send({ type: "workercount", n }); } catch (e) { /* kapaniyor */ }
      }
    }
  }

  console.log(`[PRIMARY ${process.pid}] Baslatiliyor. Min=${MIN_WORKERS} Max=${MAX_WORKERS}`);
  for (let i = 0; i < MIN_WORKERS; i++) spawn();
  broadcastCount();

  // Bir worker olurse yerine yenisini koy (kendini iyilestirme / self-healing)
  cluster.on("exit", (worker) => {
    workerReq.delete(worker.id);
    if (Object.keys(cluster.workers).length < MIN_WORKERS) {
      console.log(`[PRIMARY] Worker ${worker.process.pid} dustu, yenisi baslatiliyor.`);
      spawn();
      broadcastCount();
    }
  });

  // Otomatik olceklendirme dongusu
  setInterval(() => {
    let total = 0;
    for (const c of workerReq.values()) total += c;
    for (const k of workerReq.keys()) workerReq.set(k, 0); // sayaci sifirla
    const rps = total / 2; // 2 saniyelik pencere
    const n = Object.keys(cluster.workers).length;
    const rpsPerWorker = rps / n;

    if (rpsPerWorker > RPS_UP && n < MAX_WORKERS) {
      console.log(`[SCALE UP ⬆]  RPS=${rps.toFixed(0)} (worker basi ${rpsPerWorker.toFixed(0)}) -> ${n + 1} worker`);
      spawn();
      broadcastCount();
    } else if (rpsPerWorker < RPS_DOWN && n > MIN_WORKERS) {
      console.log(`[SCALE DOWN ⬇] RPS=${rps.toFixed(0)} (worker basi ${rpsPerWorker.toFixed(0)}) -> ${n - 1} worker`);
      const firstId = Object.keys(cluster.workers)[0];
      cluster.workers[firstId].kill();
      broadcastCount();
    }
  }, 2000);

  return;
}

/* =========================================================================
 *  WORKER SURECI - Express e-ticaret uygulamasi
 * ========================================================================= */
const express = require("express");
const products = require("./data/products");

// Her worker ayni SQLite dosyasini kullanir (AWS RDS ortak veritabani gibi).
// Tablo/WAL ana surecte kuruldu; burada sadece acip busy_timeout veriyoruz.
const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA busy_timeout = 5000");

let reqCount = 0;         // bu araliktaki istek sayisi (olceklendirme icin)
let workerCount = MIN_WORKERS;
process.on("message", (m) => { if (m && m.type === "workercount") workerCount = m.n; });

// Her saniye istek sayimizi ana surece bildir (o da toplam yuku hesaplayip olcekler)
setInterval(() => {
  if (process.send) { try { process.send({ type: "reqcount", count: reqCount }); } catch (e) {} }
  reqCount = 0;
}, 1000);

const app = express();
app.use(express.json());

// Her istegi say ve hangi worker'in cevapladigini basliga yaz (ELB gozlemi)
app.use((req, res, next) => {
  reqCount++;
  res.set("X-Served-By", `worker-${process.pid}`);
  next();
});

app.use(express.static(path.join(__dirname, "public")));

app.get("/api/products", (req, res) => res.json(products));

app.get("/api/scale-info", (req, res) => {
  res.json({ servedBy: process.pid, activeWorkers: workerCount, maxWorkers: MAX_WORKERS });
});

app.post("/api/checkout", (req, res) => {
  const { musteri, items } = req.body || {};
  if (!items || !items.length) return res.status(400).json({ hata: "Sepet bos" });
  let toplam = 0;
  const detay = [];
  for (const it of items) {
    const p = products.find((x) => x.id === it.id);
    if (!p) continue;
    const adet = Math.max(1, parseInt(it.qty) || 1);
    toplam += p.fiyat * adet;
    detay.push(`${p.ad} x${adet}`);
  }
  const tarih = new Date().toISOString();
  const info = db.prepare(
    "INSERT INTO siparisler(musteri,urunler,toplam,tarih) VALUES(?,?,?,?)"
  ).run(musteri || "Misafir", detay.join(", "), toplam, tarih);
  res.json({ ok: true, siparisNo: info.lastInsertRowid, toplam, servedBy: process.pid });
});

app.get("/api/orders", (req, res) => {
  const rows = db.prepare("SELECT * FROM siparisler ORDER BY id DESC LIMIT 20").all();
  res.json(rows);
});

app.get("/health", (req, res) => res.json({ status: "ok", worker: process.pid }));

app.listen(PORT, () => console.log(`[WORKER ${process.pid}] hazir -> http://localhost:${PORT}`));
