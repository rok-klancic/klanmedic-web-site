// Visual smoke test for the Klanmedic site.
//
// Run:            npm run test:visual
// One-time setup: npm install && npx playwright install chromium
//
// What it does: serves the repo root on an ephemeral local port, opens
// headless Chromium at several viewport widths, passes the hero intro gate
// like a real visitor, then asserts layout/mechanical invariants:
//   - no horizontal page overflow
//   - header logo not clipped, CTA on one line
//   - burger menu / desktop nav swap at the right breakpoints
//   - service tile pattern + captions not clipped
//   - team strips: auto-advance (375/768/1440 only), click opens one strip, open
//     portrait in color, closed duotone; below sm a centered carousel whose open
//     card is enlarged, sm..lg thin strips in a row moved by swipes (a small swipe
//     opens the neighbouring strip), lg+ the accordion
//   - Fraunces/Manrope fonts actually load
//   - no console errors/warnings, no failed (>=400) requests
//   - dead anchors match EXPECTED_DEAD_ANCHORS (see below)
//   - service subpages (storitve/*.html, storitve/estetika/*.html and
//     storitve/zobozdravstvo/*.html): full-bleed hero image, cards reveal on
//     scroll, card expands into a full-width inline panel top-aligned with
//     the viewport, other cards stay clickable, close button returns to the
//     grid (gastroenterology); accordion rows or plain intro text on the
//     estetika and zobozdravstvo detail pages
//   - Estetika and Zobozdravstvo hubs (storitve/estetika.html,
//     storitve/zobozdravstvo.html): plain link-cards, each one leading to a
//     detail page
//   - info pages (narocanje.html, urnik.html, cenik.html): light smoke —
//     full-bleed hero image, no overflow, fonts load
//   - header search: icon visible at every width; the drop panel opens and
//     takes focus, finds entries with/without diacritics, arrow keys move the
//     highlight, Escape closes and returns focus; following a result opens the
//     right card and scrolls it to just below the header (another page, same
//     page); service pages open and scroll to the card named in a #sub-<slug>
//     URL
// Screenshots for manual review are (over)written to tests/screenshots/.
//
// Requires internet (Google Fonts + Alpine CDN). Exit code 1 on any failure.

import { chromium } from "playwright";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = resolve(HERE, "..");
const SHOTS = resolve(HERE, "screenshots");

// Viewport widths to test. Keep in sync with the breakpoints used in
// index.html (currently sm=640, lg=1024).
const WIDTHS = [375, 640, 768, 1024, 1440, 1920, 2560, 3440];

// Viewport height for a width: phone, desktop, or a real ultrawide (3440x1440).
function viewportHeight(width) {
  if (width < 800) return 812;
  if (width >= 3000) return 1440;
  return 900;
}

// Anchors that intentionally point at pages that do not exist yet.
// Updated for the narocanje/urnik/cenik pages: all nav anchors now point
// at real pages, so the landing page has no intentionally dead anchors.
const EXPECTED_DEAD_ANCHORS = [].sort();

// Service detail pages. Expandable pages declare card counts; pages with a
// hero lead can also provide its expected copy. Intro-only pages have no cards.
const SUBPAGES = [
  {
    path: "storitve/interna-medicina.html",
    cards: 6,
    lead: "Ambulanta je namenjena odkrivanju in zdravljenju bolezni trebuha (želodca, črevesja, hemoroidov, analnega srbeža, žolčnika in žolčnih kamnov ter trebušne slinavke).",
  },
  { path: "storitve/estetika/oblikovanje-telesa.html", cards: 4 },
  { path: "storitve/estetika/ambulanta-debelost.html", cards: 5 },
  { path: "storitve/estetika/nega-koze.html", cards: 6 },
  {
    path: "storitve/estetika/lasje.html",
    cards: 0,
    intro: [
      "Izvajamo terapije pri zmanjšanju kvalitete las, povečanem izpadanju las in plešavosti.",
      "Izvedemo analizo las in lasišča ter individualno izberemo terapijo.",
      "Uporabljamo lasersko stimulacijo rasti las in pomlajevanje lasišča HaiRestart z laserjem SP Dynamis Fotona, stimulacijo rasti z microneedlingom Dermapen 4 in eksosomi MG-EXO-GROW in stimulacijo rasti las in pomlajevanje lasišča s PRP – lastnimi rastnimi faktorji.",
      "Terapije lahko kombiniramo z LED terapijo z medicinsko certificirano napravo Dermalux TriWave.",
    ].join(" "),
  },
  { path: "storitve/estetika/laserske-terapije.html", cards: 12 },
  {
    path: "storitve/estetika/magnetne-terapije.html",
    cards: 0,
    intro: [
      "Pri funkcionalni magnetni stimulaciji na stolu Magneto Stym stimuliramo mišice medeničnega dna in hrbta pri urinski in fekalni inkontinenci, rehabilitaciji mišic medeničnega dna po operaciji, prolapsu medeničnih organov, hemoroidih, kroničnem prostatitisu, poporodni regeneraciji in krepitvi mišic medeničnega dna.",
      "Pri terapiji sedimo oblečeni na stolu ter se osredotočimo na povečanje vzdržljivosti in moči mišic medeničnega dna in hrbta.",
    ].join(" "),
  },
  {
    path: "storitve/estetika/hiperbaricna-terapija.html",
    cards: 0,
    intro: [
      "Pri terapiji dihamo 90–100 % kisik na povišanem tlaku.",
      "Zaradi povišanega tlaka se v krvi raztopi veliko večja količina kisika, ki tako lahko doseže vse celice in tkiva, tudi slabše prekrvavljene.",
      "S terapijo s hiperbarično kisikovo komoro OXY izboljšamo celične procese, sproščanje rastnih faktorjev in endorfinov.",
      "Hiperbarično kisikovo terapijo priporočamo pri stresu in izgorelosti, za splošno izboljšanje počutja, pri slabem spancu in utrujenosti, glavobolih in migrenah, za lajšanje bolečin, regeneracijo po poškodbah in operacijah ter pospešitev celjenja ran.",
    ].join(" "),
  },
  {
    path: "storitve/estetika/fotobiomodulacija.html",
    cards: 0,
    intro: [
      "Fotobiomodulacija je terapija, pri kateri uporabljamo svetlobo točno določenih valovnih dolžin za povečano produkcijo energije (ATP) v mitohondrijih celic.",
      "Uporabljamo medicinsko certificirane naprave Dermalux TriWave in laser SP Dynamis Fotona.",
      "Terapijo priporočamo za lajšanje sklepno-mišičnih bolečin, celjenje ran, sindrom pekočih ust, nevralgije, izpadanje las in vnetja ustne sluznice pri onkološkem zdravljenju.",
    ].join(" "),
  },
  // Zobozdravstvo detail pages. `intro` may be one string (one paragraph) or
  // an array (one entry per paragraph).
  { path: "storitve/zobozdravstvo/estetsko-zobozdravstvo.html", cards: 3 },
  {
    path: "storitve/zobozdravstvo/implantologija.html",
    cards: 0,
    intro: "Z vsadki nadomeščamo posamezne ali več manjkajočih zob. Z njimi oskrbimo tudi v celoti brezzobe čeljusti. V primerih, ko imamo na voljo malo kosti, izvajamo tudi dvig sinusnega dna. Uporabljamo sistem Advan. Po vsaditvi na implantatih izdelamo ustrezne fiksne ali snemne protetične nadomestke.",
  },
  {
    path: "storitve/zobozdravstvo/ortodontija.html",
    cards: 0,
    intro: "Uporabljamo sistem Invisalign. Če želite popoln nasmeh, je Invisalign prava izbira za premik zob v idealen položaj. Invisalign opornice so udobne, snemljive, skoraj nevidne in ne vplivajo na vaše vsakodnevno življenje. Vzdrževanje ustne higiene z zobno ščetko in nitko poteka normalno. Pred jedjo pa jih enostavno odstranite. Pred začetkom zdravljenja naredimo 3D posnetek vaših zob in plan terapij.",
  },
  {
    path: "storitve/zobozdravstvo/endodontija.html",
    cards: 0,
    intro: "Zdravljenje koreninskih kanalov izvajamo z dentalnim mikroskopom Zeiss. Koreninske kanale širimo strojno. Endodontsko zdravljenje dopolnimo s Fotonino tehnologijo ustvarjanja pulzov (SSP in SWEEPS®), ki uspešno odpravlja glavne pomanjkljivosti klasičnih kemično-mehanskih postopkov zdravljenja: nezmožnost popolnega čiščenja in razkuževanja anatomsko zapletenih koreninskih kanalov.",
  },
  { path: "storitve/zobozdravstvo/zobna-protetika.html", cards: 4 },
  {
    path: "storitve/zobozdravstvo/preventivno-zobozdravstvo.html",
    cards: 0,
    intro: [
      "Veliko skrb posvečamo preventivi: čiščenje trdih in mehkih zobnih oblog z individualnim svetovanjem.",
      "Posebno pozornost posvečamo odkrivanju in zdravljenju parodontalne bolezni. Poleg klasičnih metod zdravljenja se poslužujemo tudi dopolnilne terapije parodontalne bolezni z laserjem Fotona.",
    ],
  },
  {
    path: "storitve/zobozdravstvo/prf-centrifuga.html",
    cards: 0,
    intro: [
      "S horizontalno centrifugo in centrifugo s fiksnim kotom izdelujemo PRF (Platelet-Rich Fibrin, bogat s trombociti). PRF velja za koncentrat trombocitov druge generacije, za katerega je značilno daljše sproščanje rastnih faktorjev. Postopki centrifugiranja so krajši in ne zahtevajo uporabe kemičnih dodatkov, kot so antikoagulanti. PRF je konsistenten z načeli tkivnega inženirstva, saj ne predstavlja zgolj kopičenja celic in rastnih faktorjev, temveč vsebuje tudi ogrodje (fibrinsko matrico), ki služi kot podporna struktura za regeneracijo tkiva. PRF vsebuje tudi levkocite (bele krvničke), ki imajo pomembno vlogo pri obrambi pred patogeni in vključevanju biomaterialov v tkivo.",
      "Indikacije:",
    ],
  },
];
// Nested detail pages (accordion / plain text) live in these folders.
const NESTED_PREFIXES = ["storitve/estetika/", "storitve/zobozdravstvo/"];
const isNested = (path) => NESTED_PREFIXES.some((prefix) => path.startsWith(prefix));
// The hubs are link-card pages: no expandable cards, each card navigates to a
// deeper page.
const HUBS = [
  { path: "storitve/estetika.html", cards: 8, folder: "/estetika/" },
  { path: "storitve/zobozdravstvo.html", cards: 7, folder: "/zobozdravstvo/" },
];
const SUBPAGE_WIDTHS = [375, 1440, 1920, 3440];

// Active-page markers in the header: aria-current="page" on the current
// item (desktop + mobile markup are both in the DOM; the breadcrumb also
// carries aria-current but sits outside <header>). Top-level service pages
// mark both Storitve and their submenu item; nested Estetika pages mark
// only their leaf item. Landing and info pages each mark their own item.
const EXPECTED_CURRENT_MARKERS = {
  landing: 2,
  subpage: 4,
  nestedSubpage: 2,
  info: 2,
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

function startServer() {
  return new Promise((done) => {
    const server = http.createServer(async (req, res) => {
      try {
        let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
        if (path.endsWith("/")) path += "index.html";
        const file = resolve(ROOT, "." + path);
        if (!file.startsWith(ROOT)) throw new Error("outside root");
        const data = await readFile(file);
        res.writeHead(200, {
          "content-type": MIME[extname(file).toLowerCase()] ?? "application/octet-stream",
        });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end("not found");
      }
    });
    server.listen(0, "127.0.0.1", () => {
      done({ server, port: server.address().port });
    });
  });
}

const JS = {
  state: () => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }),
  // The closed search panel is collapsed to zero height and `inert`; Playwright's
  // isVisible() would still call its clipped input visible.
  searchPanelOpen: () => {
    const panel = document.querySelector("#search-panel");
    return !panel.inert && panel.getBoundingClientRect().height > 0;
  },
  // Viewport top of the open subservice panel (null if none is open). After a
  // card is opened by a link it should sit just below the 80px fixed header.
  openPanelTop: () => {
    const panel = [...document.querySelectorAll(".sub-panel")].find(
      (p) => getComputedStyle(p).display !== "none"
    );
    return panel ? Math.round(panel.getBoundingClientRect().top) : null;
  },
  header: () => {
    const span = document.querySelector("header nav a span");
    const cta = document.querySelector("header nav > div > a[href*='narocanje']");
    const s = span.getBoundingClientRect();
    const c = cta.getBoundingClientRect();
    return {
      logoClipped: span.scrollWidth > s.width + 1,
      ctaWrapped: c.height > 40,
      burgerVisible: getComputedStyle(document.querySelector("button[aria-label='Meni']")).display !== "none",
      desktopNavVisible: getComputedStyle(document.querySelector("header nav ul")).display !== "none",
      searchVisible: getComputedStyle(document.querySelector("button[aria-label='Iskanje']")).display !== "none",
    };
  },
  captions: () => [...document.querySelectorAll("#services h3")].map((h) => {
    const box = Math.round(h.getBoundingClientRect().width);
    return { text: h.textContent.trim(), clipped: h.scrollWidth > box + 1 };
  }),
  tiles: () => [...document.querySelectorAll("#services a")].map((a) => Math.round(a.getBoundingClientRect().width)),
  cardTitleOffsets: () => [...document.querySelectorAll("[data-image-card]")]
    .map((card) => {
      const title = card.querySelector(".card-sheet-title");
      return title
        ? Math.round(title.getBoundingClientRect().top - card.getBoundingClientRect().top)
        : null;
    })
    .filter((offset) => offset !== null),
  fonts: async () => {
    await document.fonts.ready;
    return { fraunces: document.fonts.check("16px Fraunces"), manrope: document.fonts.check("16px Manrope") };
  },
  deadAnchors: () => [...document.querySelectorAll('a[href^="#"]')].map((a) => {
    const href = a.getAttribute("href");
    try {
      return href !== "#" && !!document.querySelector(href) ? null : href;
    } catch {
      return href;
    }
  }).filter(Boolean),
  currentMarkers: () => document.querySelectorAll("header [aria-current='page']").length,
};

function checkCardTitleAlignment(rec, offsets, label) {
  if (offsets.length < 2) return;
  const spread = Math.max(...offsets) - Math.min(...offsets);
  if (spread > 2)
    rec.problems.push(`${label} card titles start at different positions (spread=${spread}px)`);
}

async function runWidth(browser, width, port) {
  const height = viewportHeight(width);
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const rec = { width, problems: [] };

  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      rec.problems.push(`console ${m.type()}: ${m.text().slice(0, 150)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) rec.problems.push(`http ${r.status()}: ${r.url().slice(-90)}`);
  });
  page.on("requestfailed", (r) => rec.problems.push(`request failed: ${r.url().slice(-90)}`));

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
  await page.mouse.click(width / 2, Math.round(height * 0.4));
  await page.waitForFunction(() => window.Alpine && Alpine.store("intro").ready, undefined, { timeout: 8000 });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: resolve(SHOTS, `${width}-hero.png`) });

  // overflow (top of page)
  let st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth) rec.problems.push(`horizontal overflow at top: ${st.scrollWidth} > ${st.innerWidth}`);

  // header
  const h = await page.evaluate(JS.header);
  if (h.logoClipped) rec.problems.push("header logo text clipped");
  if (h.ctaWrapped) rec.problems.push("header CTA wrapped to two lines");
  const expectBurger = width < 1024;
  if (h.burgerVisible !== expectBurger)
    rec.problems.push(`burger visibility wrong (visible=${h.burgerVisible}, expected=${expectBurger})`);
  if (h.desktopNavVisible === expectBurger)
    rec.problems.push(`desktop nav visibility wrong (visible=${h.desktopNavVisible})`);
  if (!h.searchVisible)
    rec.problems.push("search button is hidden (it is shown at every width)");

  // search drop panel: opens from the header icon, finds entries by words
  // with or without diacritics, moves with the arrow keys, closes with Esc
  const headerHeight = () => page.evaluate(() => document.querySelector("header").getBoundingClientRect().height);
  const searchClosedHeight = await headerHeight();
  await page.click("button[aria-label='Iskanje']");
  await page.waitForTimeout(500);
  if (!(await page.evaluate(JS.searchPanelOpen)))
    rec.problems.push("search panel did not open");
  else {
    if (!(await page.evaluate(() => document.activeElement?.getAttribute("role") === "combobox")))
      rec.problems.push("search input is not focused after opening");
    if ((await headerHeight()) < searchClosedHeight + 40)
      rec.problems.push("header did not extend for the search panel");

    const options = page.locator("#search-results [role='option']");
    await page.fill("#search-panel input", "invisalign");
    await page.waitForTimeout(200);
    const firstTitle = await options.first().locator("span").first().textContent().catch(() => "");
    if (firstTitle?.trim() !== "Ortodontija")
      rec.problems.push(`search "invisalign": first result is "${firstTitle?.trim()}", expected "Ortodontija"`);

    await page.fill("#search-panel input", "ciscenje");
    await page.waitForTimeout(200);
    if ((await options.count()) < 1)
      rec.problems.push('search "ciscenje" (no diacritics) found nothing');

    await page.fill("#search-panel input", "zzzzqq");
    await page.waitForTimeout(200);
    if (!(await page.getByText("Ni zadetkov.", { exact: false }).isVisible()))
      rec.problems.push("search shows no empty-state message");

    await page.fill("#search-panel input", "laser");
    await page.waitForTimeout(200);
    await page.keyboard.press("ArrowDown");
    const selected = await page.evaluate(() => document.querySelector("#search-results [aria-selected='true']")?.id);
    if (selected !== "search-option-1")
      rec.problems.push(`arrow down did not move the highlight (selected=${selected})`);
    st = await page.evaluate(JS.state);
    if (st.scrollWidth > st.innerWidth)
      rec.problems.push(`horizontal overflow with search open: ${st.scrollWidth} > ${st.innerWidth}`);
    await page.screenshot({ path: resolve(SHOTS, `${width}-search.png`) });

    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    if (await page.evaluate(JS.searchPanelOpen))
      rec.problems.push("search panel did not close on Escape");
    if (await page.evaluate(() => document.activeElement?.getAttribute("aria-label") !== "Iskanje"))
      rec.problems.push("focus did not return to the search icon after Escape");
    if (Math.abs((await headerHeight()) - searchClosedHeight) > 1)
      rec.problems.push("header height did not return after closing search");
  }

  // active-page markers
  const markers = await page.evaluate(JS.currentMarkers);
  if (markers !== EXPECTED_CURRENT_MARKERS.landing)
    rec.problems.push(`expected ${EXPECTED_CURRENT_MARKERS.landing} aria-current markers on the landing, got ${markers}`);

  // service tiles: 3 full-width banners on phones (so "Gastroenterologija" fits at 20px)
  const tiles = await page.evaluate(JS.tiles);
  const captions = await page.evaluate(JS.captions);
  for (const c of captions.filter((c) => c.clipped))
    rec.problems.push(`caption clipped: "${c.text}"`);
  if (width === 375 && !(tiles.length === 3 && tiles.every((w) => w > 300 && Math.abs(w - tiles[0]) <= 1)))
    rec.problems.push(`service tile pattern wrong: [${tiles}]`);
  // below lg the first tile is a banner, so title offsets only line up in the 3-column row
  if (width >= 1024)
    checkCardTitleAlignment(rec, await page.evaluate(JS.cardTitleOffsets), "landing");

  // mobile menu
  if (width < 1024) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.click("button[aria-label='Meni']");
    await page.waitForTimeout(500);
    if (!(await page.locator("#mobile-menu").isVisible()))
      rec.problems.push("mobile menu did not open");
    await page.screenshot({ path: resolve(SHOTS, `${width}-menu.png`) });

    // the services group expands into its sub-links
    await page.click("#mobile-menu button[aria-controls='mobile-services-menu']");
    await page.waitForTimeout(300);
    if (!(await page.locator("#mobile-services-menu").isVisible()))
      rec.problems.push("mobile services submenu did not expand");
    await page.screenshot({ path: resolve(SHOTS, `${width}-menu-open.png`) });

    // Zobozdravstvo and Estetika are links to their hub pages; a separate
    // chevron button expands their subpages without closing the menu
    for (const [hub, label, sub] of [
      ["zobozdravstvo.html", "Podmeni zobozdravstva", "#mobile-zobozdravstvo-menu"],
      ["estetika.html", "Podmeni estetike", "#mobile-estetika-menu"],
    ]) {
      if (!(await page.locator(`#mobile-services-menu a[href$='/${hub}']`).isVisible()))
        rec.problems.push(`mobile menu has no visible link to ${hub}`);
      await page.click(`#mobile-menu button[aria-label='${label}']`);
      await page.waitForTimeout(300);
      if (!(await page.locator(sub).isVisible()))
        rec.problems.push(`mobile ${label} did not expand ${sub}`);
      if (!(await page.locator("#mobile-menu").isVisible()))
        rec.problems.push(`mobile menu closed when toggling ${label}`);
    }

    // tapping a nav link inside the menu must close it
    await page.click("#mobile-menu a[href='#services']");
    await page.waitForTimeout(500);
    if (await page.locator("#mobile-menu").isVisible())
      rec.problems.push("mobile menu did not close after link tap");
  } else {
    // desktop submenus are a full-width panel inside the header: it opens
    // on hover, the header grows taller, and it closes after the pointer
    // leaves (150ms delay + 300ms height transition)
    const headerHeight = () => page.evaluate(() => document.querySelector("header").getBoundingClientRect().height);
    const closedHeight = await headerHeight();
    for (const [label, menu, shot] of [
      ["Podmeni storitev", "#desktop-services-menu", "submenu"],
      ["Podmeni cenik", "#desktop-cenik-menu", "submenu-cenik"],
    ]) {
      await page.hover(`button[aria-label='${label}']`);
      await page.waitForTimeout(600);
      if (!(await page.locator(menu).isVisible()))
        rec.problems.push(`desktop submenu ${menu} did not open on hover`);
      if ((await headerHeight()) < closedHeight + 100)
        rec.problems.push(`header did not extend for ${menu}`);
      await page.screenshot({ path: resolve(SHOTS, `${width}-${shot}.png`) });
      if (menu === "#desktop-services-menu") {
        // Zobozdravstvo and Estetika start collapsed and expand on hover of
        // their row; only one of the two is open at a time
        if (await page.locator("#desktop-estetika-menu").isVisible())
          rec.problems.push("Estetika subpages should start collapsed");
        if (await page.locator("#desktop-zobozdravstvo-menu").isVisible())
          rec.problems.push("Zobozdravstvo subpages should start collapsed");
        await page.hover("#desktop-services-menu button[aria-label='Podmeni zobozdravstva']");
        await page.waitForTimeout(400);
        if (!(await page.locator("#desktop-zobozdravstvo-menu").isVisible()))
          rec.problems.push("Zobozdravstvo subpages did not open on hover");
        if ((await page.locator("#desktop-zobozdravstvo-menu a").count()) !== 7)
          rec.problems.push("expected 7 Zobozdravstvo subpage links");
        await page.screenshot({ path: resolve(SHOTS, `${width}-submenu-zobozdravstvo.png`) });
        await page.hover("#desktop-services-menu button[aria-label='Podmeni estetike']");
        await page.waitForTimeout(400);
        if (!(await page.locator("#desktop-estetika-menu").isVisible()))
          rec.problems.push("Estetika subpages did not open on hover");
        if (await page.locator("#desktop-zobozdravstvo-menu").isVisible())
          rec.problems.push("Zobozdravstvo subpages stayed open next to Estetika");
        await page.screenshot({ path: resolve(SHOTS, `${width}-submenu-estetika.png`) });
      }
      await page.mouse.move(10, 700);
      await page.waitForTimeout(700);
      if ((await page.locator(menu).isVisible()) || (await headerHeight()) > closedHeight + 1)
        rec.problems.push(`desktop submenu ${menu} did not close after hover leaves`);
    }
  }

  // services screenshot
  await page.locator("#services").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.locator("#services").screenshot({ path: resolve(SHOTS, `${width}-services.png`) });

  // team strips: clicking a strip opens exactly that one; the open portrait is
  // in full color, closed ones are a forest/sage duotone. Before any click, the
  // open strip advances by itself (checked at one width per layout only: it
  // costs ~7 s). Below sm (640) the cards are a centered scroll-snap carousel;
  // from sm to lg (1024) thin strips in a swipable row; from lg the accordion.
  {
    const openIndex = () =>
      page.evaluate(() => [...document.querySelectorAll("#team .team-strip")].findIndex((el) => el.classList.contains("is-open")));
    if (width === 375 || width === 768 || width === 1440) {
      await page.mouse.move(2, 2); // keep the pointer off the strips: hovering pauses auto-advance
      await page.evaluate(() => document.querySelector("#team .team-strips").scrollIntoView({ block: "center" }));
      const before = await openIndex();
      await page.waitForTimeout(7000);
      const after = await openIndex();
      if (after === before) rec.problems.push(`team strips did not auto-advance (open stayed ${before})`);
      if (width < 1024) {
        const scrolled = await page.evaluate(() => document.querySelector("#team .team-strips").scrollLeft);
        if (scrolled < 10) rec.problems.push(`team carousel did not scroll on auto-advance (scrollLeft=${scrolled})`);
      }
    }
    await page.locator("#team").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.locator("#team .team-strip").nth(2).click();
    await page.waitForTimeout(1100);
    if (width < 640) {
      // Phone: centered carousel, the open card is full size, neighbors smaller.
      const carousel = await page.evaluate(() => {
        const track = document.querySelector("#team .team-strips");
        const cards = [...document.querySelectorAll("#team .team-strip")];
        const box = cards[2].getBoundingClientRect();
        const tr = track.getBoundingClientRect();
        const scaleOf = (el) => new DOMMatrix(getComputedStyle(el).transform).a;
        const dots = [...document.querySelectorAll("#team .team-dot")];
        return {
          scrollable: track.scrollWidth > track.clientWidth + 1,
          cardInView: box.left >= -1 && box.right <= window.innerWidth + 1,
          centerOffset: Math.round(box.left + box.width / 2 - (tr.left + tr.width / 2)),
          openScale: scaleOf(cards[2]),
          neighborScale: scaleOf(cards[3]),
          dots: dots.length,
          currentDots: dots.map((d, i) => (d.getAttribute("aria-current") === "true" ? i : -1)).filter((i) => i >= 0),
        };
      });
      if (!carousel.scrollable) rec.problems.push("team carousel is not horizontally scrollable");
      if (!carousel.cardInView) rec.problems.push("team carousel: the selected card is not fully in the viewport");
      if (Math.abs(carousel.centerOffset) > 4)
        rec.problems.push(`team carousel: the selected card is not centered (off by ${carousel.centerOffset}px)`);
      if (Math.abs(carousel.openScale - 1) > 0.01)
        rec.problems.push(`team carousel: the open card is not full size (scale ${carousel.openScale})`);
      if (carousel.neighborScale > 0.95)
        rec.problems.push(`team carousel: a neighbor card is not smaller (scale ${carousel.neighborScale})`);
      if (carousel.dots !== 7 || carousel.currentDots.length !== 1 || carousel.currentDots[0] !== 2)
        rec.problems.push(`team carousel dots wrong (count ${carousel.dots}, current ${JSON.stringify(carousel.currentDots)})`);
    } else if (width < 1024) {
      // Tablet: thin strips in a row that does not fit; the open strip sits at
      // the left edge, and a sideways swipe opens the next or previous strip.
      const geometry = () =>
        page.evaluate(() => {
          const track = document.querySelector("#team .team-strips");
          const strips = [...document.querySelectorAll("#team .team-strip")];
          const tr = track.getBoundingClientRect();
          const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
          const rects = strips.map((el) => el.getBoundingClientRect());
          const open = strips.findIndex((el) => el.classList.contains("is-open"));
          return {
            scrollable: track.scrollWidth > track.clientWidth + 1,
            open,
            pad,
            // each strip's left edge relative to the pad edge
            offsets: rects.map((r) => Math.round(r.left - tr.left - pad)),
            widths: rects.map((r) => Math.round(r.width)),
            right: rects.map((r) => Math.round(r.right)),
            dotsShown: [...document.querySelectorAll("#team .team-dot")].some((d) => d.offsetParent !== null),
            innerWidth: window.innerWidth,
          };
        });
      const g = await geometry();
      if (!g.scrollable) rec.problems.push("team strips: the row is not horizontally scrollable");
      if (g.open !== 2 || Math.abs(g.offsets[2]) > 3)
        rec.problems.push(`team strips: the open strip is not at the left edge (open ${g.open}, offset ${g.offsets[2]}px)`);
      if (g.right[2] > g.innerWidth + 1) rec.problems.push("team strips: the open strip is not fully in the viewport");
      if (g.widths[2] < 2 * g.widths[3])
        rec.problems.push(`team strips: the open strip is not much wider than a closed one (${g.widths[2]} vs ${g.widths[3]}px)`);
      if (!(g.right[6] > g.innerWidth)) rec.problems.push("team strips: the last strips do not run off screen");
      if (g.dotsShown) rec.problems.push("team strips: carousel dots must be hidden from sm");
      // Swipes: the row is moved by JS (touch drag, trackpad wheel), never by
      // native scrolling or snapping, so a small swipe opens the neighbouring
      // strip instead of snapping past the end of the row.
      const drag = (dx) =>
        page.evaluate(async (dx) => {
          const track = document.querySelector("#team .team-strips");
          const r = track.getBoundingClientRect();
          const x0 = r.left + r.width * 0.5;
          const y = r.top + 60;
          const fire = (type, x) =>
            track.dispatchEvent(
              new PointerEvent(type, { pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, bubbles: true })
            );
          fire("pointerdown", x0);
          for (let i = 1; i <= 6; i++) {
            fire("pointermove", x0 + (dx * i) / 6);
            await new Promise((resolve) => requestAnimationFrame(resolve));
          }
          fire("pointerup", x0 + dx);
        }, dx);
      await page.waitForTimeout(400);
      // Regression: a small forward swipe from strip 0 opens strip 1 (it used to
      // snap to the end of the row and open the last strip).
      await page.evaluate(() => document.querySelectorAll("#team .team-strip")[0].click());
      await page.waitForTimeout(1300);
      await drag(-60);
      await page.waitForTimeout(1300);
      const small = await geometry();
      if (small.open !== 1 || Math.abs(small.offsets[1]) > 3)
        rec.problems.push(`team strips: a small forward swipe from strip 0 did not open strip 1 at the left edge (open ${small.open}, offset ${small.offsets[1]}px)`);
      // A backward swipe from strip 2 opens strip 1.
      await page.evaluate(() => document.querySelectorAll("#team .team-strip")[2].click());
      await page.waitForTimeout(1300);
      await drag(110);
      await page.waitForTimeout(1300);
      const after = await geometry();
      if (after.open !== 1 || Math.abs(after.offsets[1]) > 3)
        rec.problems.push(`team strips: a swipe to strip 1 did not open it at the left edge (open ${after.open}, offset ${after.offsets[1]}px)`);
      // A sideways trackpad swipe opens the next strip.
      const box = await page.locator("#team .team-strips").boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + 60);
      await page.mouse.wheel(120, 0);
      await page.waitForTimeout(1500);
      const wheeled = await geometry();
      if (wheeled.open !== 2 || Math.abs(wheeled.offsets[2]) > 3)
        rec.problems.push(`team strips: a sideways wheel swipe did not open strip 2 at the left edge (open ${wheeled.open}, offset ${wheeled.offsets[2]}px)`);
      // The row ends flush: a long swipe to the end leaves the last strip
      // right-aligned (no empty space after it), and that strip is the open one.
      await drag(-1200);
      await page.waitForTimeout(1500);
      const end = await page.evaluate(() => {
        const track = document.querySelector("#team .team-strips");
        const strips = [...document.querySelectorAll("#team .team-strip")];
        const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
        return {
          open: strips.findIndex((el) => el.classList.contains("is-open")),
          gap: Math.round(window.innerWidth - pad - strips[strips.length - 1].getBoundingClientRect().right),
          atEnd: track.scrollLeft >= track.scrollWidth - track.clientWidth - 2,
        };
      });
      if (!end.atEnd) rec.problems.push("team strips: a swipe to the end did not reach the end of the row");
      if (end.open !== 6) rec.problems.push(`team strips: at the end of the row the last strip is not open (open ${end.open})`);
      if (Math.abs(end.gap) > 3)
        rec.problems.push(`team strips: the last strip is not right-aligned at the end of the row (off by ${end.gap}px)`);
      // Opening a strip that cannot reach the left edge glides only as far as the
      // row goes, and eases to a stop there instead of hitting the end at speed.
      await page.locator("#team .team-strip").nth(0).click();
      await page.waitForTimeout(1300);
      await page.evaluate(() => {
        const track = document.querySelector("#team .team-strips");
        window.__scrollLog = [];
        const tick = () => {
          window.__scrollLog.push(track.scrollLeft);
          if (window.__scrollLog.length < 90) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      // Clicked from the page: Playwright's own click() first scrolls the strip
      // into view, which would jump the row and spoil the log.
      await page.evaluate(() => document.querySelectorAll("#team .team-strip")[5].click());
      await page.waitForTimeout(1500);
      const log = await page.evaluate(() => window.__scrollLog);
      const steps = log.slice(1).map((v, i) => Math.abs(v - log[i]));
      let lastMove = steps.length - 1;
      while (lastMove > 0 && steps[lastMove] < 0.5) lastMove--;
      if (steps[lastMove] > 4)
        rec.problems.push(`team strips: the glide to a strip near the end stops abruptly (last step ${Math.round(steps[lastMove])}px)`);
      // The final checks below look at strip 2: put it back.
      await page.locator("#team .team-strip").nth(2).click();
      await page.waitForTimeout(1100);
    }
    const team = await page.evaluate(() => {
      const strips = [...document.querySelectorAll("#team .team-strip")];
      // Each strip has a true-color photo plus a duotone copy (#team-duotone
      // filter) on top that fades out when the strip opens.
      const duoOf = (el) => getComputedStyle(el.querySelector(".team-strip__img--duo"));
      const baseOf = (el) => getComputedStyle(el.querySelector(".team-strip__img:not(.team-strip__img--duo)"));
      const open = strips.map((el, i) => (el.classList.contains("is-open") ? i : -1)).filter((i) => i >= 0);
      const closed = strips.find((el) => !el.classList.contains("is-open"));
      return {
        count: strips.length,
        open,
        openDuoOpacity: open.length ? duoOf(strips[open[0]]).opacity : null,
        openBaseFilter: open.length ? baseOf(strips[open[0]]).filter : null,
        closedDuoOpacity: duoOf(closed).opacity,
        closedDuoFilter: duoOf(closed).filter,
        hasDuotoneFilter: !!document.querySelector("filter#team-duotone"),
      };
    });
    if (team.open.length !== 1 || team.open[0] !== 2)
      rec.problems.push(`team strip click did not open exactly strip 2 (open: ${JSON.stringify(team.open)} of ${team.count})`);
    else if (team.openDuoOpacity !== "0" || team.openBaseFilter !== "none")
      rec.problems.push(`open team portrait is not full color (duotone opacity: ${team.openDuoOpacity}, base filter: ${team.openBaseFilter})`);
    if (!team.hasDuotoneFilter) rec.problems.push("svg filter #team-duotone is missing from the page");
    if (team.closedDuoOpacity !== "1" || !/team-duotone/.test(team.closedDuoFilter))
      rec.problems.push(`closed team portraits are not duotone (opacity: ${team.closedDuoOpacity}, filter: ${team.closedDuoFilter})`);
    // A plain viewport shot: an element shot of #team (taller than the viewport
    // at some widths) re-lays the page out and shows the strips at the wrong size.
    await page.mouse.move(2, 2);
    await page.evaluate(() => document.querySelector("#team .team-strips").scrollIntoView({ block: "center" }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: resolve(SHOTS, `${width}-team.png`) });
  }

  // overflow after full scroll
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth) rec.problems.push(`horizontal overflow at bottom: ${st.scrollWidth} > ${st.innerWidth}`);

  // fonts
  const fonts = await page.evaluate(JS.fonts);
  if (!fonts.fraunces || !fonts.manrope) rec.problems.push(`fonts not loaded: ${JSON.stringify(fonts)}`);

  // dead anchors vs expected list
  const dead = [...new Set(await page.evaluate(JS.deadAnchors))].sort();
  const unexpected = dead.filter((d) => !EXPECTED_DEAD_ANCHORS.includes(d));
  const stale = EXPECTED_DEAD_ANCHORS.filter((d) => !dead.includes(d));
  if (unexpected.length) rec.problems.push(`unexpected dead anchors: ${unexpected.join(", ")}`);
  if (stale.length)
    rec.problems.push(`anchors in EXPECTED_DEAD_ANCHORS now exist — update the list: ${stale.join(", ")}`);

  await context.close();
  return rec;
}

async function runSubpage(browser, width, port, path, cardCount, intro = null, lead = null) {
  const height = viewportHeight(width);
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const name = path
    .replace("storitve/", "")
    .replace(/\.html$/, "")
    .replace("/", "--");
  const rec = { width, subpage: name, problems: [] };

  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      rec.problems.push(`console ${m.type()}: ${m.text().slice(0, 150)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) rec.problems.push(`http ${r.status()}: ${r.url().slice(-90)}`);
  });
  page.on("requestfailed", (r) => rec.problems.push(`request failed: ${r.url().slice(-90)}`));

  await page.goto(`http://127.0.0.1:${port}/${path}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: resolve(SHOTS, `${width}-${name}-hero.png`) });

  // active-page markers
  const markers = await page.evaluate(JS.currentMarkers);
  const expectedMarkers = isNested(path)
    ? EXPECTED_CURRENT_MARKERS.nestedSubpage
    : EXPECTED_CURRENT_MARKERS.subpage;
  if (markers !== expectedMarkers)
    rec.problems.push(`expected ${expectedMarkers} aria-current markers, got ${markers}`);

  // overflow at top
  let st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth)
    rec.problems.push(`horizontal overflow at top: ${st.scrollWidth} > ${st.innerWidth}`);

  // hero image is full-bleed and actually loaded
  const hero = await page.evaluate(() => {
    const img = document.querySelector("main section img");
    const box = img?.getBoundingClientRect();
    return {
      loaded: !!img && img.complete && img.naturalWidth > 0,
      width: box ? Math.round(box.width) : 0,
    };
  });
  if (!hero.loaded) rec.problems.push("hero image not loaded");
  if (hero.width !== width) rec.problems.push(`hero image not full-bleed (width=${hero.width})`);

  if (lead !== null) {
    const actualLead = (await page.locator("main section h1 + p").textContent())
      ?.replace(/\s+/g, " ")
      .trim() ?? "";
    if (actualLead !== lead) rec.problems.push("hero intro paragraph does not match expected copy");
  }

  // fonts
  const fonts = await page.evaluate(JS.fonts);
  if (!fonts.fraunces || !fonts.manrope)
    rec.problems.push(`fonts not loaded: ${JSON.stringify(fonts)}`);

  // card grid renders the expected number of cards
  // (estetika and zobozdravstvo detail pages use the accordion list: .sub-row rows)
  const accordion = isNested(path);
  const cards = await page.locator(accordion ? ".sub-row" : "[data-card]").count();
  if (cards !== cardCount)
    rec.problems.push(`expected ${cardCount} subservice ${accordion ? "rows" : "cards"}, got ${cards}`);

  // Nested detail pages link back to their hub at the top and the bottom
  if (isNested(path)) {
    const hubName = path.startsWith("storitve/zobozdravstvo/") ? "Zobozdravstvo" : "Estetiko";
    const hubFile = path.startsWith("storitve/zobozdravstvo/") ? "zobozdravstvo.html" : "estetika.html";
    const backLinks = await page
      .locator(`a[href="../${hubFile}"]:visible`, { hasText: `Nazaj na ${hubName}` })
      .count();
    if (backLinks !== 2)
      rec.problems.push(`expected 2 "Nazaj na ${hubName}" links (top + bottom), got ${backLinks}`);
  }

  if (intro !== null) {
    const expectedParagraphs = Array.isArray(intro) ? intro : [intro];
    const paragraph = page.locator("#storitve > div > p");
    const paragraphCount = await paragraph.count();
    if (paragraphCount !== expectedParagraphs.length)
      rec.problems.push(`expected ${expectedParagraphs.length} intro paragraph(s), got ${paragraphCount}`);
    const actualParagraphs = (await paragraph.allTextContents()).map((t) => t.replace(/\s+/g, " ").trim());
    if (actualParagraphs.join("\n") !== expectedParagraphs.join("\n"))
      rec.problems.push("intro paragraph does not match expected copy");
    const gridCount = await page.locator(".sub-grid").count();
    if (gridCount !== 0) rec.problems.push(`expected no card grid, got ${gridCount}`);

    await page.locator("#storitve").screenshot({ path: resolve(SHOTS, `${width}-${name}-intro.png`) });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    st = await page.evaluate(JS.state);
    if (st.scrollWidth > st.innerWidth)
      rec.problems.push(`horizontal overflow at bottom: ${st.scrollWidth} > ${st.innerWidth}`);

    await context.close();
    return rec;
  }

  if (accordion) {
    const heads = page.locator(".sub-row-head");
    // One row open at a time, the first on load: its head is expanded, its
    // panel is not inert, every other panel is inert.
    const openRows = () =>
      page.evaluate(() =>
        [...document.querySelectorAll(".sub-row")]
          .map((r, i) => (r.classList.contains("is-open") ? i : -1))
          .filter((i) => i >= 0)
      );
    const startOpen = await openRows();
    if (startOpen.length !== 1 || startOpen[0] !== 0)
      rec.problems.push(`expected only the first row open on load, got [${startOpen}]`);
    const inertState = await page.evaluate(() =>
      [...document.querySelectorAll(".sub-row-panel")].map((p) => p.inert)
    );
    if (inertState[0] !== false || !inertState.slice(1).every(Boolean))
      rec.problems.push("only the first row's panel should be non-inert on load");
    if ((await heads.first().getAttribute("aria-expanded")) !== "true")
      rec.problems.push("first row head is not aria-expanded on load");
    const panelH = await page.evaluate(
      () => document.querySelector(".sub-row.is-open .sub-row-panel")?.getBoundingClientRect().height ?? 0
    );
    if (panelH < 20) rec.problems.push(`opened row has no visible panel (height ${panelH}px)`);

    // Rows show only their title (no short description), and titles are never
    // underlined.
    const heads2 = await page.evaluate(() => ({
      shorts: document.querySelectorAll(".sub-row-short").length,
      decorations: [...document.querySelectorAll(".sub-row-title")].map(
        (t) => getComputedStyle(t).textDecorationLine
      ),
    }));
    if (heads2.shorts) rec.problems.push(`${heads2.shorts} short descriptions still in the rows`);
    if (heads2.decorations.some((d) => d !== "none")) rec.problems.push("a row title is underlined");

    // A row that was just opened must sit in view, centred in the area between
    // the header and the bottom of the window (or, when taller than that, with
    // its top just under the header). At the very end of the page the centre
    // may not be reachable, so only visibility is required there.
    const placement = (pg, id) =>
      pg.evaluate((id) => {
        const row = id ? document.getElementById(id) : document.querySelector(".sub-row.is-open");
        const r = row.getBoundingClientRect();
        const hb = document.querySelector("header").getBoundingClientRect().bottom;
        const room = innerHeight - hb;
        return {
          top: r.top - hb,
          bottom: innerHeight - r.bottom,
          off: (r.top + r.bottom) / 2 - (hb + room / 2),
          fits: r.height + 32 <= room,
          atEnd: scrollY >= document.documentElement.scrollHeight - innerHeight - 2,
        };
      }, id);
    const checkPlaced = (p, label) => {
      if (p.fits) {
        if (p.top < -2 || p.bottom < -2)
          rec.problems.push(`${label}: opened row is not fully in view (top ${Math.round(p.top)}, bottom ${Math.round(p.bottom)})`);
        else if (Math.abs(p.off) > 6 && !p.atEnd)
          rec.problems.push(`${label}: opened row is ${Math.round(p.off)}px off the centre`);
      } else if (Math.abs(p.top - 16) > 6 && !p.atEnd) {
        rec.problems.push(`${label}: tall opened row should sit just under the header (top ${Math.round(p.top)}px)`);
      }
    };

    // Images. From lg the open row's photo is the one shown in the sticky side
    // frame (and the in-panel image is hidden); below lg the side frame is
    // hidden and the open panel carries its own image.
    const checkImages = async (label) => {
      const s = await page.evaluate(() => {
        const visible = (el) => {
          if (!el || el.offsetParent === null) return false;
          const r = el.getBoundingClientRect();
          return r.width > 20 && r.height > 20;
        };
        const rows = [...document.querySelectorAll(".sub-row")];
        const openIdx = rows.findIndex((r) => r.classList.contains("is-open"));
        const figures = [...document.querySelectorAll(".sub-figure")];
        const shown = figures.filter((f) => f.classList.contains("is-shown"));
        const inPanel = openIdx >= 0 ? rows[openIdx].querySelector(".sub-row-inner img") : null;
        // below lg the in-panel image sits under the text, smaller than the
        // row and centred in it
        let geo = null;
        if (visible(inPanel)) {
          const ir = inPanel.getBoundingClientRect();
          const rr = rows[openIdx].getBoundingClientRect();
          const text = rows[openIdx].querySelector(".sub-row-inner > div > div");
          geo = {
            imgW: ir.width,
            rowW: rr.width,
            centreOff: (ir.left + ir.right) / 2 - (rr.left + rr.right) / 2,
            below: text ? ir.top >= text.getBoundingClientRect().bottom - 1 : true,
          };
        }
        return {
          geo,
          split: window.innerWidth >= 1024,
          openIdx,
          figures: figures.length,
          rows: rows.length,
          shownCount: shown.length,
          shownIdx: shown.length ? figures.indexOf(shown[0]) : -1,
          shownVisible: shown.length ? visible(shown[0]) && getComputedStyle(shown[0]).opacity > 0.9 : false,
          inPanelVisible: visible(inPanel),
          anyFigureVisible: figures.some((f) => visible(f)),
        };
      });
      if (s.split) {
        if (s.shownCount !== 1) rec.problems.push(`${label}: expected 1 side image shown, got ${s.shownCount}`);
        else if (!s.shownVisible) rec.problems.push(`${label}: side image not visible`);
        if (s.figures === s.rows && s.openIdx >= 0 && s.shownIdx !== s.openIdx)
          rec.problems.push(`${label}: side image is #${s.shownIdx}, open row is #${s.openIdx}`);
        if (s.inPanelVisible) rec.problems.push(`${label}: in-panel image visible in the split layout`);
      } else {
        if (s.anyFigureVisible) rec.problems.push(`${label}: side image visible below lg`);
        if (s.openIdx >= 0 && !s.inPanelVisible) rec.problems.push(`${label}: open panel has no visible image`);
        if (s.geo) {
          if (!s.geo.below) rec.problems.push(`${label}: in-panel image is not below the text`);
          if (s.geo.imgW > s.geo.rowW * 0.9)
            rec.problems.push(`${label}: in-panel image is not smaller than the row (${Math.round(s.geo.imgW)} of ${Math.round(s.geo.rowW)}px)`);
          if (Math.abs(s.geo.centreOff) > 3)
            rec.problems.push(`${label}: in-panel image is ${Math.round(s.geo.centreOff)}px off the row's centre`);
        }
      }
    };
    await checkImages("on load");
    await page.screenshot({ path: resolve(SHOTS, `${width}-${name}-expanded.png`) });

    // opening another row closes the first (only one open) and swaps the image
    if (cards > 1) {
      await heads.last().scrollIntoViewIfNeeded();
      await heads.last().click();
      await page.waitForTimeout(800);
      const afterOpen = await openRows();
      if (afterOpen.length !== 1 || afterOpen[0] !== cards - 1)
        rec.problems.push(`expected only the last row open after clicking it, got [${afterOpen}]`);
      if ((await heads.first().getAttribute("aria-expanded")) !== "false")
        rec.problems.push("first row stayed expanded when another row opened");
      await checkImages("after opening the last row");
      checkPlaced(await placement(page), "after opening the last row");
      // clicking the open row closes it; the photo stays up
      await heads.last().click();
      await page.waitForTimeout(800);
      if ((await openRows()).length !== 0) rec.problems.push("row did not close on second click");
      if (width >= 1024) {
        const stillShown = await page.locator(".sub-figure.is-shown").count();
        if (stillShown !== 1) rec.problems.push(`side image should stay up after closing, ${stillShown} shown`);
      }
    }

    // keyboard: Enter on a focused head opens it
    await heads.first().focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(800);
    if ((await heads.first().getAttribute("aria-expanded")) !== "true")
      rec.problems.push("Enter did not open the focused row");
    await checkImages("after Enter");

    // overflow at bottom
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    st = await page.evaluate(JS.state);
    if (st.scrollWidth > st.innerWidth)
      rec.problems.push(`horizontal overflow at bottom: ${st.scrollWidth} > ${st.innerWidth}`);

    // deep link: #sub-<slug> opens that row and scrolls it below the header
    const lastSlug = (await page.locator(".sub-row").last().getAttribute("id")) ?? "";
    const deep = await context.newPage();
    await deep.goto(`http://127.0.0.1:${port}/${path}#${lastSlug}`, { waitUntil: "networkidle" });
    await deep.waitForTimeout(2500);
    const deepState = await deep.evaluate((id) => {
      const row = document.getElementById(id);
      return row
        ? {
            open: row.classList.contains("is-open"),
            openCount: document.querySelectorAll(".sub-row.is-open").length,
          }
        : null;
    }, lastSlug);
    if (!deepState || !deepState.open)
      rec.problems.push(`deep link #${lastSlug} did not open its row`);
    else if (deepState.openCount !== 1)
      rec.problems.push(`deep link #${lastSlug}: expected it to be the only open row, got ${deepState.openCount}`);
    else checkPlaced(await placement(deep, lastSlug), `deep link #${lastSlug}`);

    await context.close();
    return rec;
  }

  // Reveal observes the whole grid with a 15% intersection threshold. Aim
  // at its middle so tall, one-column grids cross that threshold on phones.
  await page
    .locator("[data-card]")
    .nth(Math.floor(cards / 2))
    .scrollIntoViewIfNeeded();
  await page
    .waitForFunction(
      () => document.querySelector(".sub-grid")?.classList.contains("cards-in"),
      undefined,
      { timeout: 5000 }
    )
    .catch(() => rec.problems.push("cards never revealed (cards-in missing)"));
  await page.waitForTimeout(1800);
  const revealed = await page.evaluate(() =>
    [...document.querySelectorAll("[data-card]")].every(
      (c) => Number(getComputedStyle(c).opacity) > 0.95
    )
  );
  if (!revealed) rec.problems.push("cards still hidden after reveal");
  checkCardTitleAlignment(rec, await page.evaluate(JS.cardTitleOffsets), name);

  // grid columns: 1 on phones, 2 on sm/md, 3 on lg, 4 on 2xl and up. Measured after
  // the reveal, since the entrance transform's stagger delays otherwise
  // break rows into single-card groups mid-flight.
  const expectedColumns = width >= 1536 ? 4 : width >= 1024 ? 3 : width >= 640 ? 2 : 1;
  const columns = await page.evaluate(() => {
    const rows = new Map();
    [...document.querySelectorAll("[data-card]")].forEach((card) => {
      const top = Math.round(card.getBoundingClientRect().top);
      rows.set(top, (rows.get(top) ?? 0) + 1);
    });
    return Math.max(...rows.values());
  });
  if (columns !== expectedColumns)
    rec.problems.push(`grid has ${columns} columns (expected ${expectedColumns})`);

  // clicking a card expands it into a full-width inline panel
  await page.locator("[data-card] > button:visible").first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(SHOTS, `${width}-${name}-flight.png`) });
  await page.waitForTimeout(1500);
  let open = await page.locator(".sub-panel:visible").count();
  if (open !== 1) rec.problems.push(`card did not expand (${open} visible panels)`);

  // the expanded panel spans the whole grid width
  const widths = await page.evaluate(() => {
    const grid = document.querySelector(".sub-grid");
    const openCard = [...grid.querySelectorAll("[data-card]")].find((c) => {
      const panel = c.querySelector(".sub-panel");
      return panel && getComputedStyle(panel).display !== "none";
    });
    return {
      grid: grid.clientWidth,
      card: openCard ? Math.round(openCard.getBoundingClientRect().width) : 0,
    };
  });
  if (widths.card && Math.abs(widths.card - widths.grid) > 3)
    rec.problems.push(`expanded card is not full width (${widths.card} vs ${widths.grid})`);

  // the expanded panel must be top-aligned with the viewport, sitting
  // just below the fixed header (offset ≈ 88px)
  const topAligned = await page.evaluate(() => {
    const panel = [...document.querySelectorAll(".sub-panel")].find(
      (p) => getComputedStyle(p).display !== "none"
    );
    const rect = panel?.getBoundingClientRect();
    if (!rect) return "panel not found for top-alignment check";
    return rect.top < 40 || rect.top > 150
      ? `expanded panel not top-aligned below header (top=${Math.round(rect.top)}px)`
      : null;
  });
  if (topAligned) rec.problems.push(topAligned);

  await page.screenshot({ path: resolve(SHOTS, `${width}-${name}-expanded.png`) });

  // other cards stay clickable while one is expanded. (The open card's
  // own hit button goes display:none, so the visible-match list shrinks
  // by one — last() works at every card count, nth(1) would not on
  // two-card pages.)
  await page.locator("[data-card] > button:visible").last().click();
  await page.waitForTimeout(1500);
  open = await page.locator(".sub-panel:visible").count();
  if (open !== 1) rec.problems.push(`switching to another card failed (${open} visible panels)`);

  // the X close button stays pinned below the header while a panel taller
  // than the viewport scrolls, and never leaves the panel
  const stickyProblem = await page.evaluate(async () => {
    const panel = [...document.querySelectorAll(".sub-panel")].find(
      (p) => getComputedStyle(p).display !== "none"
    );
    const x = panel?.querySelector('button[aria-label="Zapri"]');
    if (!panel || !x) return "close X button not found in the open panel";
    const pr = panel.getBoundingClientRect();
    const scrollable = pr.height - window.innerHeight;
    if (scrollable < 120) return null; // panel fits the viewport: nothing to pin
    window.scrollTo(0, window.scrollY + Math.min(scrollable / 2, pr.height / 2));
    await new Promise((r) => setTimeout(r, 300));
    const top = x.getBoundingClientRect().top;
    const pr2 = panel.getBoundingClientRect();
    const xr = x.getBoundingClientRect();
    if (top < 90 || top > 120) return `close X not pinned below the header (top=${Math.round(top)}px)`;
    if (xr.bottom > pr2.bottom + 1) return "close X left the bottom of its panel";
    return null;
  });
  if (stickyProblem) rec.problems.push(stickyProblem);

  // the X button returns to the normal card view
  await page.getByRole("button", { name: "Zapri", exact: true }).click();
  await page.waitForTimeout(1500);
  open = await page.locator(".sub-panel:visible").count();
  if (open !== 0) rec.problems.push(`panel did not close (${open} visible panels)`);

  // the closed card (the last one) is centered in the area below the fixed
  // header — unless the page bottom stops the scroll short of that
  const centerOffset = await page.evaluate(() => {
    const cards = [...document.querySelectorAll("[data-card]")];
    const rect = cards[cards.length - 1].getBoundingClientRect();
    const atBottom =
      window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2;
    const atTop = window.scrollY <= 1;
    if (atBottom || atTop) return null;
    return Math.round(rect.top + rect.height / 2 - (88 + (window.innerHeight - 88) / 2));
  });
  if (centerOffset !== null && Math.abs(centerOffset) > 60)
    rec.problems.push(`closed card not centered (off by ${centerOffset}px)`);

  // overflow at bottom
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth)
    rec.problems.push(`horizontal overflow at bottom: ${st.scrollWidth} > ${st.innerWidth}`);

  // deep link: opening the page at #sub-<slug> expands that card (this is how
  // search results reach a card). A fresh page, so it is a real load rather
  // than a hash change.
  const lastId = await page.locator(".sub-panel").last().getAttribute("id");
  const deep = await context.newPage();
  await deep.goto(`http://127.0.0.1:${port}/${path}#${lastId}`, { waitUntil: "networkidle" });
  await deep.waitForTimeout(2500);
  const deepOpen = deep.locator(".sub-panel:visible");
  if ((await deepOpen.count()) !== 1 || (await deepOpen.first().getAttribute("id")) !== lastId)
    rec.problems.push(`deep link #${lastId} did not open its card (${await deepOpen.count()} open panels)`);
  else {
    const deepTop = await deep.evaluate(JS.openPanelTop);
    // On a very tall viewport the page bottom can stop the scroll short of the
    // header: then the panel sits as high as the page allows, which is fine.
    const deepAtBottom = await deep.evaluate(
      () => window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2,
    );
    if (deepTop === null || (!deepAtBottom && (deepTop < 80 || deepTop > 130)))
      rec.problems.push(`deep link #${lastId} opened its card but did not scroll to it (panel top=${deepTop}px)`);
  }

  await context.close();
  return rec;
}

// The Estetika hub: 8 plain link-cards (no expandable panels), every card
// leads to a detail page that does have expandable cards.
async function runHub(browser, width, port, { path, cards: expectedCards, folder }) {
  const height = viewportHeight(width);
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const name = path
    .replace("storitve/", "")
    .replace(/\.html$/, "")
    .replace("/", "--");
  const rec = { width, subpage: name, problems: [] };

  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      rec.problems.push(`console ${m.type()}: ${m.text().slice(0, 150)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) rec.problems.push(`http ${r.status()}: ${r.url().slice(-90)}`);
  });
  page.on("requestfailed", (r) => rec.problems.push(`request failed: ${r.url().slice(-90)}`));

  await page.goto(`http://127.0.0.1:${port}/${path}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: resolve(SHOTS, `${width}-${name}-hero.png`) });

  // active-page markers (hub counts as a storitve page)
  const markers = await page.evaluate(JS.currentMarkers);
  if (markers !== EXPECTED_CURRENT_MARKERS.subpage)
    rec.problems.push(`expected ${EXPECTED_CURRENT_MARKERS.subpage} aria-current markers, got ${markers}`);

  // overflow at top
  let st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth)
    rec.problems.push(`horizontal overflow at top: ${st.scrollWidth} > ${st.innerWidth}`);

  // hero image is full-bleed and actually loaded
  const hero = await page.evaluate(() => {
    const img = document.querySelector("main section img");
    const box = img?.getBoundingClientRect();
    return {
      loaded: !!img && img.complete && img.naturalWidth > 0,
      width: box ? Math.round(box.width) : 0,
    };
  });
  if (!hero.loaded) rec.problems.push("hero image not loaded");
  if (hero.width !== width) rec.problems.push(`hero image not full-bleed (width=${hero.width})`);

  // fonts
  const fonts = await page.evaluate(JS.fonts);
  if (!fonts.fraunces || !fonts.manrope)
    rec.problems.push(`fonts not loaded: ${JSON.stringify(fonts)}`);

  // exactly the expected number of link cards, none of them expandable
  const linkCards = await page.locator("#storitve a").count();
  if (linkCards !== expectedCards)
    rec.problems.push(`expected ${expectedCards} hub link cards, got ${linkCards}`);
  checkCardTitleAlignment(rec, await page.evaluate(JS.cardTitleOffsets), name);
  const dataCards = await page.locator("#storitve [data-card]").count();
  if (dataCards !== 0)
    rec.problems.push(`hub must not use expandable cards (found ${dataCards})`);

  // overflow at bottom
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth)
    rec.problems.push(`horizontal overflow at bottom: ${st.scrollWidth} > ${st.innerWidth}`);

  // following the first card must land on a detail page with expandable cards
  await page.locator("#storitve a").first().click();
  await page.waitForURL((url) => url.pathname.includes(folder), { timeout: 10000 });
  await page.waitForTimeout(400);
  const detailTitle = (await page.locator("main h1").textContent())?.trim();
  if (!detailTitle) rec.problems.push("clicked hub card leads to a page without a title");

  await context.close();
  return rec;
}

async function runInfoPage(browser, width, port, path) {
  const height = viewportHeight(width);
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const name = path.replace(".html", "");
  const rec = { width, subpage: name, problems: [] };

  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      rec.problems.push(`console ${m.type()}: ${m.text().slice(0, 150)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) rec.problems.push(`http ${r.status()}: ${r.url().slice(-90)}`);
  });
  page.on("requestfailed", (r) => rec.problems.push(`request failed: ${r.url().slice(-90)}`));

  await page.goto(`http://127.0.0.1:${port}/${path}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: resolve(SHOTS, `${width}-${name}.png`) });

  // active-page markers
  const markers = await page.evaluate(JS.currentMarkers);
  if (markers !== EXPECTED_CURRENT_MARKERS.info)
    rec.problems.push(`expected ${EXPECTED_CURRENT_MARKERS.info} aria-current markers, got ${markers}`);

  // overflow at top
  let st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth)
    rec.problems.push(`horizontal overflow at top: ${st.scrollWidth} > ${st.innerWidth}`);

  // hero image is full-bleed and actually loaded
  const hero = await page.evaluate(() => {
    const img = document.querySelector("main section img");
    const box = img?.getBoundingClientRect();
    return {
      loaded: !!img && img.complete && img.naturalWidth > 0,
      width: box ? Math.round(box.width) : 0,
    };
  });
  if (!hero.loaded) rec.problems.push("hero image not loaded");
  if (hero.width !== width) rec.problems.push(`hero image not full-bleed (width=${hero.width})`);

  // fonts
  const fonts = await page.evaluate(JS.fonts);
  if (!fonts.fraunces || !fonts.manrope)
    rec.problems.push(`fonts not loaded: ${JSON.stringify(fonts)}`);

  // cenik: in-page search (highlight + jump)
  if (path === "cenik.html") {
    const counter = () => page.evaluate(() => document.querySelector("#pregled [aria-live]")?.textContent.trim());
    const currentRow = () =>
      page.evaluate(() => {
        const el = document.querySelector("[data-cenik-row][data-current]");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { text: el.textContent.trim().slice(0, 40), inView: r.top >= 0 && r.bottom <= window.innerHeight };
      });

    // the search is an icon in the jump bar's row; it opens in place of the links
    const barRows = () =>
      page.evaluate(() => {
        const tops = [...document.querySelectorAll("#pregled nav a, #pregled button[aria-label='Iskanje po ceniku']")]
          .filter((e) => e.getClientRects().length)
          .map((e) => Math.round(e.getBoundingClientRect().top));
        return { tops, h: document.querySelector("#pregled").getBoundingClientRect().height };
      });
    const bar = await barRows();
    if (Math.max(...bar.tops) - Math.min(...bar.tops) > 24 || bar.h > 70)
      rec.problems.push(`cenik bar: search icon is not on the jump links' line (tops ${bar.tops}, height ${bar.h})`);
    if (await page.locator("#cenik-search").isVisible())
      rec.problems.push("cenik search field is visible before the icon is clicked");
    await page.click("#pregled button[aria-label='Iskanje po ceniku']");
    await page
      .waitForFunction(() => document.activeElement?.id === "cenik-search", null, { timeout: 2000 })
      .catch(() => rec.problems.push("cenik search field is not focused after clicking the icon"));
    await page.fill("#cenik-search", "laser");
    await page.waitForTimeout(900); // debounce + smooth scroll
    const count = Number((await counter())?.split("/")[1]);
    if (!(count > 1)) rec.problems.push(`cenik search "laser": counter is "${await counter()}", expected 2+ matches`);
    const first = await currentRow();
    if (!first) rec.problems.push('cenik search "laser": no current row');
    else if (!first.inView) rec.problems.push('cenik search "laser": current row is not in the viewport');
    await page.screenshot({ path: resolve(SHOTS, `${width}-cenik-search.png`) });

    await page.press("#cenik-search", "Enter");
    await page.waitForTimeout(700);
    const second = await currentRow();
    if (!second || second.text === first?.text) rec.problems.push("cenik search: Enter did not move to the next match");

    await page.fill("#cenik-search", "hiperbaricna"); // no diacritics in the query
    await page.waitForTimeout(900);
    if ((await counter()) !== "1 / 3")
      rec.problems.push(`cenik search "hiperbaricna": counter is "${await counter()}", expected "1 / 3"`);

    await page.fill("#cenik-search", "zzzzqq");
    await page.waitForTimeout(500);
    if ((await counter()) !== "Ni zadetkov") rec.problems.push("cenik search shows no empty-state message");
    st = await page.evaluate(JS.state);
    if (st.scrollWidth > st.innerWidth)
      rec.problems.push(`cenik search: horizontal overflow: ${st.scrollWidth} > ${st.innerWidth}`);

    await page.fill("#cenik-search", "laser");
    await page.waitForTimeout(500);
    await page.press("#cenik-search", "Escape");
    const left = await page.evaluate(() => document.querySelectorAll("[data-match], [data-current], main[data-searching]").length);
    if (left) rec.problems.push("cenik search: Escape did not clear the highlights");
    await page
      .locator("#cenik-search")
      .waitFor({ state: "hidden", timeout: 2000 })
      .catch(() => rec.problems.push("cenik search: Escape did not close the field"));
    await page
      .locator("#pregled nav")
      .waitFor({ state: "visible", timeout: 2000 })
      .catch(() => rec.problems.push("cenik search: jump links did not come back after closing"));
    await page.evaluate(() => window.scrollTo(0, 0));
  }

  // overflow at bottom
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(500);
  st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth)
    rec.problems.push(`horizontal overflow at bottom: ${st.scrollWidth} > ${st.innerWidth}`);

  await context.close();
  return rec;
}

// Footer service switcher (flat tabs): each page starts on its own service, a
// tab shows that service's contacts and hours under KONTAKT / DELOVNI ČAS
// labels, the active tab is a plain underlined tab at every width, tabs always
// show their full names (the row wraps on narrow phones), and switching never
// moves the footer. Tabs are found by data-key.
const FOOTER_PAGES = [
  { path: "narocanje.html", start: "gastro" },
  { path: "storitve/zobozdravstvo/implantologija.html", start: "zobna" },
  { path: "storitve/estetika/lasje.html", start: "estetika" },
];
const FOOTER_TEL = {
  gastro: "tel:+38659912340",
  zobna: "tel:+38651415868",
  estetika: "tel:+38631391662",
};

async function runFooter(browser, width, port, { path, start }) {
  const height = viewportHeight(width);
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const rec = { width, subpage: `footer ${path}`, problems: [] };
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      rec.problems.push(`console ${m.type()}: ${m.text().slice(0, 150)}`);
  });

  await page.goto(`http://127.0.0.1:${port}/${path}`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(400);

  const tabs = page.locator("footer [role='tablist'] [role='tab']");
  if ((await tabs.count()) !== 3) rec.problems.push(`expected 3 service tabs, got ${await tabs.count()}`);

  const read = () =>
    page.evaluate(() => {
      const f = document.querySelector("footer");
      const selected = [...f.querySelectorAll("[role='tab'][aria-selected='true']")].map((b) => b.dataset.key);
      const panel = [...f.querySelectorAll("[role='tabpanel']")].find((p) => !p.closest("[inert]") && !p.inert);
      const visibleTels = [...f.querySelectorAll("a[href^='tel:']")]
        .filter((a) => !a.closest("[inert]"))
        .map((a) => a.getAttribute("href"));
      // the two field labels above the contacts and the hours (textContent: they are uppercased by CSS)
      const labels = panel ? [...panel.querySelectorAll("p")].map((p) => p.textContent.trim()) : [];
      // the active tab is a plain underlined text tab, and all tabs share one row
      const active = f.querySelector("[role='tab'][aria-selected='true']");
      const cs = getComputedStyle(active);
      const mark = { underline: cs.borderBottomWidth, bg: cs.backgroundColor };
      // tabs show their full names and none sticks out of the tablist
      const list = f.querySelector("[role='tablist']").getBoundingClientRect();
      const tabs = [...f.querySelectorAll("[role='tab']")].map((t) => {
        const r = t.getBoundingClientRect();
        return { text: t.textContent.trim(), out: r.left < list.left - 1 || r.right > list.right + 1 };
      });
      return { selected, visibleTels, labels, mark, tabs, h: Math.round(f.getBoundingClientRect().height) };
    });

  const first = await read();
  if (first.selected.join() !== start) rec.problems.push(`default tab is "${first.selected}", expected "${start}"`);

  for (const key of Object.keys(FOOTER_TEL)) {
    await page.locator(`footer [role='tab'][data-key='${key}']`).click();
    await page.waitForTimeout(250); // tabs fade their colors (150ms); read the settled state
    const now = await read();
    if (now.selected.join() !== key) rec.problems.push(`after clicking "${key}" the selected tab is "${now.selected}"`);
    if (now.mark.underline !== "2px" || now.mark.bg !== "rgba(0, 0, 0, 0)")
      rec.problems.push(`"${key}": active tab is not a plain underlined tab (${JSON.stringify(now.mark)})`);
    if (now.tabs.map((t) => t.text).join() !== "Gastroenterologija,Zobozdravstvo,Estetika")
      rec.problems.push(`"${key}": tab labels are "${now.tabs.map((t) => t.text)}", expected the full names`);
    if (now.tabs.some((t) => t.out)) rec.problems.push(`"${key}": a tab sticks out of the tablist`);
    if (now.labels.join() !== "Kontakt,Delovni čas")
      rec.problems.push(`"${key}": field labels are "${now.labels}", expected "Kontakt,Delovni čas"`);
    if (!now.visibleTels.includes(FOOTER_TEL[key]))
      rec.problems.push(`"${key}": ${FOOTER_TEL[key]} is not in the visible panel (${now.visibleTels})`);
    const leaked = Object.entries(FOOTER_TEL).filter(([k, t]) => k !== key && now.visibleTels.includes(t));
    if (leaked.length) rec.problems.push(`"${key}": ${leaked.map(([k]) => k)} contacts are still reachable`);
    if (now.h !== first.h) rec.problems.push(`footer height changed from ${first.h} to ${now.h} on "${key}"`);
  }

  // keyboard: Home / ArrowRight / ArrowLeft move the selection and the focus
  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      return el?.getAttribute("role") === "tab" ? el.dataset.key : null;
    });
  for (const [key, expected] of [
    ["Home", "gastro"],
    ["ArrowRight", "zobna"],
    ["ArrowLeft", "gastro"],
  ]) {
    await page.keyboard.press(key);
    const sel = (await read()).selected.join();
    if (sel !== expected || (await focused()) !== expected)
      rec.problems.push(`${key}: selected "${sel}", focused "${await focused()}", expected "${expected}"`);
  }

  const st = await page.evaluate(JS.state);
  if (st.scrollWidth > st.innerWidth)
    rec.problems.push(`horizontal overflow: ${st.scrollWidth} > ${st.innerWidth}`);
  await page.locator(`footer [role='tab'][data-key='${start}']`).click(); // back to the page's own service for the screenshot
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350); // let the crossfade finish
  await page.locator("footer").screenshot({ path: resolve(SHOTS, `${width}-footer-${path.replace(/[\\/]/g, "-").replace(".html", "")}.png`) });

  await context.close();
  return rec;
}

// Following search results: a card result on another page navigates there and
// opens that card; a card result on the same page opens it without a reload.
async function runSearchNav(browser, width, port) {
  const height = viewportHeight(width);
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const rec = { width, subpage: "search-navigation", problems: [] };

  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      rec.problems.push(`console ${m.type()}: ${m.text().slice(0, 150)}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) rec.problems.push(`http ${r.status()}: ${r.url().slice(-90)}`);
  });
  page.on("requestfailed", (r) => rec.problems.push(`request failed: ${r.url().slice(-90)}`));

  const openPanels = () => page.locator(".sub-panel:visible");

  await page.goto(`http://127.0.0.1:${port}/cenik.html`, { waitUntil: "networkidle" });
  await page.click("button[aria-label='Iskanje']");
  await page.fill("#search-panel input", "invisalign");
  await page.waitForTimeout(300);
  await page.locator("#search-results [role='option']").first().click();
  try {
    await page.waitForURL((url) => url.pathname.endsWith("/storitve/zobozdravstvo/ortodontija.html"), {
      timeout: 10000,
    });
  } catch {
    rec.problems.push(`"invisalign" result did not reach zobozdravstvo/ortodontija.html (at ${page.url()})`);
  }

  await page.goto(`http://127.0.0.1:${port}/cenik.html`, { waitUntil: "networkidle" });
  await page.click("button[aria-label='Iskanje']");
  await page.fill("#search-panel input", "kolonoskopija");
  await page.waitForTimeout(300);
  await page.locator("#search-results [role='option']").first().click();
  try {
    await page.waitForURL(
      (url) => url.pathname.endsWith("/storitve/interna-medicina.html") && url.hash === "#sub-kolonoskopija",
      { timeout: 10000 }
    );
  } catch {
    rec.problems.push(`result click did not reach interna-medicina.html#sub-kolonoskopija (at ${page.url()})`);
  }
  await page.waitForFunction(() => window.Alpine, undefined, { timeout: 8000 });
  await page.waitForTimeout(2500); // card flight (~0.9 s) + glide scroll (1 s)
  if ((await openPanels().count()) !== 1)
    rec.problems.push(`card did not open after following the result (${await openPanels().count()} panels)`);
  else if ((await openPanels().first().getAttribute("aria-label")) !== "Kolonoskopija")
    rec.problems.push("wrong card opened after following the result");
  // The card sits near the page bottom: where the page cannot scroll any further
  // the panel stays as high as the page allows, which is fine (same rule as the deep link check).
  const atPageBottom = () =>
    page.evaluate(() => window.scrollY >= document.documentElement.scrollHeight - window.innerHeight - 2);
  const landedTop = await page.evaluate(JS.openPanelTop);
  if (landedTop === null || (!(await atPageBottom()) && (landedTop < 80 || landedTop > 130)))
    rec.problems.push(`page did not scroll to the card opened by the result (panel top=${landedTop}px, expected just below the header)`);
  await page.screenshot({ path: resolve(SHOTS, `${width}-search-opened-card.png`) });

  // same page: Enter on the first result switches to another card, no reload
  await page.click("button[aria-label='Iskanje']");
  await page.fill("#search-panel input", "sedacija");
  await page.waitForTimeout(300);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(2500);
  if (await page.evaluate(JS.searchPanelOpen))
    rec.problems.push("search panel stayed open after choosing a result");
  if ((await openPanels().count()) !== 1)
    rec.problems.push(`same-page result left ${await openPanels().count()} open panels`);
  else if ((await openPanels().first().getAttribute("aria-label")) !== "Sedacija")
    rec.problems.push("same-page result did not open the Sedacija card");
  const switchedTop = await page.evaluate(JS.openPanelTop);
  if (switchedTop === null || (!(await atPageBottom()) && (switchedTop < 80 || switchedTop > 130)))
    rec.problems.push(`page did not scroll to the card opened by the same-page result (panel top=${switchedTop}px)`);

  await context.close();
  return rec;
}

async function main() {
  mkdirSync(SHOTS, { recursive: true });
  const { server, port } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const results = [];
  try {
    for (const width of WIDTHS) {
      process.stdout.write(`--- landing ${width}px ---\n`);
      results.push(await runWidth(browser, width, port));
    }
    for (const { path, cards: cardCount, intro, lead } of SUBPAGES) {
      for (const width of SUBPAGE_WIDTHS) {
        process.stdout.write(`--- ${path} ${width}px ---\n`);
        results.push(await runSubpage(browser, width, port, path, cardCount, intro, lead));
      }
    }
    for (const hub of HUBS) {
      for (const width of SUBPAGE_WIDTHS) {
        process.stdout.write(`--- ${hub.path} (hub) ${width}px ---\n`);
        results.push(await runHub(browser, width, port, hub));
      }
    }
    for (const width of SUBPAGE_WIDTHS) {
      process.stdout.write(`--- search navigation ${width}px ---\n`);
      results.push(await runSearchNav(browser, width, port));
    }
    for (const fp of FOOTER_PAGES) {
      for (const width of SUBPAGE_WIDTHS) {
        process.stdout.write(`--- footer ${fp.path} ${width}px ---\n`);
        results.push(await runFooter(browser, width, port, fp));
      }
    }
    const INFO_PAGES = ["narocanje.html", "urnik.html", "cenik.html"];
    for (const path of INFO_PAGES) {
      for (const width of SUBPAGE_WIDTHS) {
        process.stdout.write(`--- ${path} ${width}px ---\n`);
        results.push(await runInfoPage(browser, width, port, path));
      }
    }
  } finally {
    await browser.close();
    server.closeAllConnections?.();
    server.close();
  }

  console.log("\n================ VERDICT ================");
  let failed = 0;
  for (const rec of results) {
    const label = rec.subpage ? `${rec.width}px ${rec.subpage}` : `${rec.width}px landing`;
    if (rec.problems.length) {
      failed++;
      console.log(`[${label}] FAIL`);
      for (const p of rec.problems) console.log(`    - ${p}`);
    } else {
      console.log(`[${label}] PASS`);
    }
  }
  console.log(`\n${results.length - failed}/${results.length} widths pass`);
  if (failed) process.exitCode = 1;
}

main();
