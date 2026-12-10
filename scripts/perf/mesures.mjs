// Mesures de performance des pages clés, connecté avec un compte de test : à lancer avant / après chaque
// changement de la phase 11 pour comparer les chiffres.
//
//   npm run perf:mesures -- https://poke-tracker-staging.vercel.app
//   (sans URL : http://localhost:8080)
//
// Compte de test : PERF_EMAIL et PERF_PASSWORD, lus dans le `.env` (voir `.env.example`) ou dans l'environnement,
// qui l'emporte.
//
// Options : --cpu=4 ralentit le processeur comme un mobile moyen ; --passages=2 refait chaque page (cache chaud).
// Le navigateur vient de Playwright (`npx playwright install chromium` la première fois).

import { chromium } from "playwright";

// Node ne lit pas le `.env` tout seul (contrairement à Next) : on le charge s'il existe.
try {
  process.loadEnvFile();
} catch {
  // Pas de `.env` : les variables viennent de l'environnement.
}

const args = process.argv.slice(2);
const option = (name, fallback) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback);
const base = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:8080").replace(/\/$/, "");
const cpu = option("cpu", 1);
const passes = option("passages", 2);
const { PERF_EMAIL: email, PERF_PASSWORD: password } = process.env;
if (!email || !password) {
  console.error("PERF_EMAIL et PERF_PASSWORD sont requis (compte de test) : à mettre dans le .env ou dans l'environnement.");
  process.exit(1);
}

const PAGES = [
  "/",
  "/jeu/moon",
  "/jeu/moon/captures",
  "/jeu/moon/shiny",
  "/jeu/moon/equipe",
  "/jeu/sword/captures",
  "/jeu/national/captures",
  "/pokemon/25",
  "/pokemon/133",
];

const kb = (bytes) => `${Math.round(bytes / 1024)} Ko`;

// PERF_CHROMIUM : chemin d'un Chromium déjà installé, à la place de celui de Playwright.
const browser = await chromium.launch({ executablePath: process.env.PERF_CHROMIUM || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });

// Connexion par le formulaire, comme un utilisateur.
await page.goto(`${base}/connexion`);
await page.locator('input[type="email"]').fill(email);
await page.locator('input[type="password"]').fill(password);
await Promise.all([page.waitForURL((url) => !url.pathname.startsWith("/connexion"), { timeout: 30_000 }), page.locator('button[type="submit"]').click()]);

const rows = [];
for (let pass = 1; pass <= passes; pass++) {
  for (const path of PAGES) {
    let transferred = 0;
    let images = 0;
    const onResponse = async (response) => {
      const size = Number(response.headers()["content-length"] ?? 0);
      transferred += size;
      if (response.request().resourceType() === "image") images++;
    };
    page.on("response", onResponse);
    const start = Date.now();
    await page.goto(`${base}${path}`, { waitUntil: "load", timeout: 60_000 });
    const metrics = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let lcp = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) lcp = entry.startTime;
          }).observe({ type: "largest-contentful-paint", buffered: true });
          setTimeout(() => {
            const nav = performance.getEntriesByType("navigation")[0];
            resolve({
              ttfb: Math.round(nav.responseStart - nav.requestStart),
              lcp: Math.round(lcp),
              html: nav.decodedBodySize,
              dom: document.getElementsByTagName("*").length,
            });
          }, 300);
        }),
    );
    page.off("response", onResponse);
    rows.push({
      passage: pass,
      page: path,
      "TTFB (ms)": metrics.ttfb,
      "LCP (ms)": metrics.lcp,
      "chargement (ms)": Date.now() - start,
      "HTML+données": kb(metrics.html),
      "transféré": kb(transferred),
      images,
      "éléments DOM": metrics.dom,
    });
  }
}

// Réactivité : temps de traitement d'un clic sur une case du living dex (coché puis décoché : rien ne change en base).
await page.goto(`${base}/jeu/moon/captures`, { waitUntil: "load" });
await page.evaluate(() => {
  window.__clicks = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (entry.name === "click") window.__clicks.push(Math.round(entry.duration));
  }).observe({ type: "event", durationThreshold: 16, buffered: true });
});
const quick = page.getByRole("button", { name: /rapide/i }).first();
if (await quick.count()) await quick.click();
const tile = page.locator("button[aria-pressed]").filter({ has: page.locator("img") }).nth(10);
for (let i = 0; i < 2; i++) {
  await tile.click();
  await page.waitForTimeout(1500);
}
const clicks = await page.evaluate(() => window.__clicks);

await browser.close();
console.log(`\nMesures sur ${base} (CPU ÷${cpu})\n`);
console.table(rows);
console.log(`Clics sur une case du living dex de Lune : ${clicks.length > 0 ? clicks.map((ms) => `${ms} ms`).join(", ") : "tous sous 16 ms"}`);
