// Path prefix from the current page back to the site root ("./", "../" or
// "../../"), read from this script's own src. Must run synchronously: after
// the page has loaded, document.currentScript is null.
const SITE_ROOT =
  (document.currentScript?.getAttribute("src") ?? "").replace(
    /src\/js\/main\.js.*$/,
    ""
  ) || "./";

document.addEventListener("alpine:init", () => {
  // The intro plays only on a session's first visit to the top of the
  // landing page. Returning visits (sessionStorage flag) and deep links
  // to any anchor other than #home land directly on the hero.
  const INTRO_SEEN_KEY = "klanmedic-intro-seen";

  const isIntroSeen = () => {
    try {
      return window.sessionStorage.getItem(INTRO_SEEN_KEY) === "1";
    } catch {
      return false;
    }
  };

  const markIntroSeen = () => {
    try {
      window.sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      // Private browsing etc. — the intro replaying is the safe fallback.
    }
  };

  const isDeepLink = () => {
    const hash = window.location.hash;
    return hash !== "" && hash !== "#home";
  };

  Alpine.store("intro", {
    entered: false,
    ready: false,
    compact: false,
    hasIntro: false, // true on the landing page, where heroIntro gates the header
  });

  // ---- Site search ------------------------------------------------------
  // The index lives in src/js/search-index.js (window.KLANMEDIC_SEARCH, edited
  // by hand). It is loaded on the first click on the search icon, so pages
  // that never search never download it. Matching ignores case and
  // diacritics, and every typed word has to match somewhere in an entry.
  const MAX_SEARCH_RESULTS = 8;

  const normalize = (text) =>
    text
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");

  let searchIndex = null; // prepared entries, null until the file has loaded
  let searchLoading = null; // in-flight load, shared by repeated clicks

  const prepareIndex = (entries) =>
    entries.map((entry) => ({
      entry,
      title: normalize(entry.title),
      section: normalize(entry.section ?? ""),
      extra: normalize(`${entry.keywords ?? ""} ${entry.syn ?? ""}`),
      desc: normalize(entry.desc ?? ""),
    }));

  const loadSearchIndex = () => {
    if (searchIndex) return Promise.resolve(searchIndex);
    if (!searchLoading) {
      searchLoading = new Promise((resolve, reject) => {
        const finish = () => {
          searchIndex = prepareIndex(window.KLANMEDIC_SEARCH ?? []);
          resolve(searchIndex);
        };
        if (window.KLANMEDIC_SEARCH) return finish();
        const script = document.createElement("script");
        script.src = `${SITE_ROOT}src/js/search-index.js`;
        script.onload = finish;
        script.onerror = () => {
          searchLoading = null; // allow a retry on the next open
          script.remove();
          reject(new Error("search index failed to load"));
        };
        document.head.appendChild(script);
      });
    }
    return searchLoading;
  };

  // Ranking: each typed word scores in every field it appears in — title
  // (starts with it / has it at a word start 30, otherwise contains it 20),
  // section 12, keywords + synonyms 10, description 6 — so an entry that
  // matches in several places outranks one that matches in one. Ties keep the
  // order of the index file.
  const searchEntries = (query) => {
    const terms = normalize(query).split(/\s+/).filter(Boolean);
    if (!terms.length || !searchIndex) return [];
    const scored = [];
    searchIndex.forEach((item, order) => {
      let score = 0;
      for (const term of terms) {
        let termScore = 0;
        if (item.title.startsWith(term) || item.title.includes(` ${term}`))
          termScore += 30;
        else if (item.title.includes(term)) termScore += 20;
        if (item.section.includes(term)) termScore += 12;
        if (item.extra.includes(term)) termScore += 10;
        if (item.desc.includes(term)) termScore += 6;
        if (!termScore) return; // a word that matches nowhere drops the entry
        score += termScore;
      }
      scored.push({ entry: item.entry, score, order });
    });
    scored.sort((a, b) => b.score - a.score || a.order - b.order);
    return scored.slice(0, MAX_SEARCH_RESULTS).map((item) => item.entry);
  };

  // Cenik page search (cenik.html). Rows stay in place: the ones that match
  // get `data-match`, the one being looked at gets `data-current`, and
  // <main data-searching> dims the rest (styles in input.css). A row matches
  // when every typed word is in its name or in its section's title, using
  // the same case/diacritic-insensitive `normalize` as the header search.
  Alpine.data("cenikSearch", () => ({
    open: false, // search field shown in place of the jump links
    query: "",
    applied: false, // a non-empty query has been searched (query itself is debounced)
    rows: [],
    matches: [], // indexes into rows
    current: -1, // position inside matches
    timer: null,

    init() {
      this.rows = [...this.$root.querySelectorAll("[data-cenik-row]")].map(
        (el) => {
          const section = el.closest("[data-cenik-section]");
          const title = section?.querySelector("h2")?.textContent ?? "";
          const name = el.firstElementChild?.textContent ?? el.textContent;
          return { el, hay: normalize(`${name} ${title}`) };
        },
      );
      this.$watch("query", () => {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.search(), 250);
      });
    },

    get status() {
      if (!this.applied) return "";
      if (!this.matches.length) return "Ni zadetkov";
      return `${this.current + 1} / ${this.matches.length}`;
    },

    search() {
      clearTimeout(this.timer);
      this.timer = null;
      const terms = normalize(this.query).split(/\s+/).filter(Boolean);
      this.applied = terms.length > 0;
      this.matches = [];
      this.rows.forEach((row, i) => {
        const hit = terms.length > 0 && terms.every((t) => row.hay.includes(t));
        row.el.toggleAttribute("data-match", hit);
        if (hit) this.matches.push(i);
      });
      this.$root.toggleAttribute("data-searching", this.matches.length > 0);
      this.current = this.matches.length ? 0 : -1;
      this.mark();
    },

    // Moves `data-current` to the current match and scrolls it to the middle
    // of the viewport, clear of the sticky header and jump bar.
    mark() {
      this.rows.forEach((row) => row.el.removeAttribute("data-current"));
      if (this.current < 0) return;
      const el = this.rows[this.matches[this.current]].el;
      el.setAttribute("data-current", "");
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    },

    // Enter right after typing applies the pending query instead of stepping.
    step(delta) {
      if (this.timer) return this.search();
      if (!this.matches.length) return;
      const n = this.matches.length;
      this.current = (this.current + delta + n) % n;
      this.mark();
    },
    next() { this.step(1); },
    prev() { this.step(-1); },

    openSearch() {
      this.open = true;
      this.$nextTick(() => this.$refs.searchInput.focus());
    },

    // Clears the highlights, swaps the jump links back in and returns focus
    // to the search icon.
    closeSearch() {
      this.query = "";
      this.search();
      this.open = false;
      this.$nextTick(() => this.$refs.searchToggle.focus());
    },
  }));

  // Footer service switcher (flat tabs): one tab per ambulanta, the selected
  // one shows its own contacts and opening hours. `initial` is the key the
  // page starts on (set per page in the footer markup). Data and keyboard
  // handling only, all classes live in the HTML. Keep the data in step with
  // narocanje.html and urnik.html.
  Alpine.data("footerServices", (initial) => ({
    active: initial || "gastro",
    services: [
      {
        key: "gastro",
        label: "Gastroenterologija",
        contacts: [
          { label: "Z napotnico", href: "tel:+38659912340", text: "+386 5 99 12340" },
          { label: "Samoplačniki", href: "tel:+38641442901", text: "+386 41 442 901" },
          { href: "mailto:info@klanmedic.si", text: "info@klanmedic.si" },
        ],
        hours: [
          { days: "Pon", time: "12:00–19:30" },
          { days: "Tor, čet, pet", time: "7:00–14:00" },
          { days: "Sre", time: "13:00–20:00" },
          { days: "Sob–Ned", time: "zaprto", closed: true },
        ],
      },
      {
        key: "zobna",
        label: "Zobozdravstvo",
        contacts: [
          { href: "tel:+38651415868", text: "+386 51 415 868" },
          { href: "mailto:lucija.klancic@klanmedic.si", text: "lucija.klancic@klanmedic.si" },
        ],
        hours: [
          { days: "Pon", time: "12:30–19:30" },
          { days: "Tor–Pet", time: "7:30–14:30" },
          { days: "Sob–Ned", time: "zaprto", closed: true },
        ],
      },
      {
        key: "estetika",
        label: "Estetika",
        contacts: [
          { href: "tel:+38631391662", text: "+386 31 391 662" },
          { href: "mailto:estetika@klanmedic.si", text: "estetika@klanmedic.si" },
        ],
        hours: [{ days: "Po dogovoru", time: "", closed: true }],
      },
    ],
    select(key) {
      this.active = key;
    },
    // Arrow keys / Home / End move between the tabs (ARIA tabs pattern).
    onKey(event) {
      const keys = this.services.map((s) => s.key);
      const i = keys.indexOf(this.active);
      let next = null;
      if (event.key === "ArrowRight") next = (i + 1) % keys.length;
      else if (event.key === "ArrowLeft") next = (i - 1 + keys.length) % keys.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = keys.length - 1;
      if (next === null) return;
      event.preventDefault();
      this.active = keys[next];
      const tab = event.currentTarget
        .closest("[role=tablist]")
        .querySelector(`[role=tab][data-key="${keys[next]}"]`);
      if (tab) tab.focus();
    },
  }));

  // Site header: mobile menu state (open / servicesOpen / estetikaOpen /
  // zoboOpen) plus
  // the desktop mega-menu. `desk` is the panel that is open, `shown` is the
  // panel whose content stays rendered, so the content doesn't vanish while
  // the header is still sliding shut. The search drop panel (searchOpen,
  // query, active) lives here too, so the three can close one another.
  Alpine.data("siteHeader", () => ({
    open: false,
    servicesOpen: false,
    estetikaOpen: false,
    zoboOpen: false,
    desk: null,
    shown: null,
    // Which row of the services panel has its subpages expanded:
    // null | 'zobozdravstvo' | 'estetika'
    deskSub: null,
    closeTimer: null,
    hoverable: window.matchMedia("(hover: hover)").matches,
    searchOpen: false,
    query: "",
    active: 0, // highlighted result (keyboard / hover)
    indexReady: false,
    searchFailed: false,
    siteRoot: SITE_ROOT,

    init() {
      this.$watch("query", () => {
        this.active = 0;
      });

      // Collapse the logo wordmark once the page is scrolled. Runs on every
      // page; on the landing page it waits until the intro has finished.
      let ticking = false;
      const syncCompact = () => {
        ticking = false;
        const intro = this.$store.intro;
        if (!intro.hasIntro || intro.ready) {
          intro.compact = window.scrollY > 0;
        }
      };
      window.addEventListener(
        "scroll",
        () => {
          if (ticking) return;
          ticking = true;
          requestAnimationFrame(syncCompact);
        },
        { passive: true }
      );
      syncCompact();
    },
    // indexReady is read so the list is recomputed once the index arrives.
    get results() {
      return this.indexReady ? searchEntries(this.query) : [];
    },
    openSearch() {
      this.closeDesk();
      this.open = false;
      this.servicesOpen = false;
      this.estetikaOpen = false;
      this.zoboOpen = false;
      this.searchOpen = true;
      this.searchFailed = false;
      loadSearchIndex().then(
        () => {
          this.indexReady = true;
        },
        () => {
          this.searchFailed = true;
        }
      );
      this.$nextTick(() =>
        this.$refs.searchInput?.focus({ preventScroll: true })
      );
    },
    closeSearch(refocus = false) {
      if (!this.searchOpen) return;
      this.searchOpen = false;
      this.query = "";
      if (refocus) this.$refs.searchButton?.focus();
    },
    toggleSearch() {
      if (this.searchOpen) this.closeSearch();
      else this.openSearch();
    },
    moveActive(step) {
      const count = this.results.length;
      if (!count) return;
      this.active = (this.active + step + count) % count;
      this.$nextTick(() =>
        document
          .getElementById(`search-option-${this.active}`)
          ?.scrollIntoView({ block: "nearest" })
      );
    },
    goActive() {
      const entry = this.results[this.active];
      if (entry) this.go(null, entry);
    },
    // Follow a result. A different page navigates normally (the link's own
    // click, or location for Enter). On the same page nothing would reload, so
    // the hash is set by hand: that scrolls to section anchors, and the
    // subservices component listens for hashchange to open a card.
    go(event, entry) {
      const target = new URL(SITE_ROOT + entry.url, window.location.href);
      const here = window.location;
      const samePage =
        target.pathname === here.pathname && target.search === here.search;
      if (!samePage) {
        if (!event) here.href = target.href;
        // Closing re-renders the list; let the navigation start first.
        window.setTimeout(() => this.closeSearch(), 0);
        return;
      }
      event?.preventDefault();
      this.closeSearch();
      if (target.hash && target.hash !== here.hash) {
        here.hash = target.hash;
      } else {
        // Same hash again (e.g. the card was closed meanwhile): hashchange
        // will not fire by itself, so re-run it and scroll manually.
        window.dispatchEvent(new HashChangeEvent("hashchange"));
        const section = target.hash
          ? document.querySelector(target.hash)
          : null;
        if (section && !target.hash.startsWith("#sub-"))
          section.scrollIntoView();
        else if (!target.hash) window.scrollTo(0, 0);
      }
    },

    openDesk(key) {
      clearTimeout(this.closeTimer);
      this.closeSearch();
      // switching panels (or reopening) always starts with the subpages collapsed
      if (this.desk !== key) this.deskSub = null;
      this.desk = this.shown = key;
    },
    toggleDesk(key) {
      if (this.desk === key) this.closeDesk();
      else this.openDesk(key);
    },
    closeDesk() {
      clearTimeout(this.closeTimer);
      this.desk = null;
      this.deskSub = null;
    },
    toggleSub(key) {
      this.deskSub = this.deskSub === key ? null : key;
    },
    closeDeskSoon() {
      clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(() => this.closeDesk(), 150);
    },
  }));

  Alpine.data("heroIntro", () => ({
    progress: 0,
    clicked: false,
    entered: false,
    navVisible: false,
    bigTextSize: 160,
    _ticking: false,
    init() {
      this.$store.intro.hasIntro = true;
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const skip = reduced || isIntroSeen() || isDeepLink();
      if (skip) {
        this.progress = 1;
        this.entered = true;
        this.$store.intro.entered = true;
        this.$store.intro.ready = true;
        this.navVisible = true;
        markIntroSeen();
        if (reduced) return;
      }
      this.measureBigText();
      this.onScroll();
      this._onWheel = (event) => {
        if (this.$store.intro.ready) {
          if (event.deltaY > 0) this.$store.intro.compact = true;
        } else {
          this.enterIntro(true);
        }
      };
      window.addEventListener("wheel", this._onWheel, { passive: true });
      window.addEventListener("touchmove", this._onWheel, { passive: true });
      this._onScroll = () => {
        if (!this._ticking) {
          requestAnimationFrame(() => {
            this.onScroll();
            this._ticking = false;
          });
          this._ticking = true;
        }
      };
      window.addEventListener("scroll", this._onScroll, { passive: true });
      window.addEventListener("resize", this._onScroll, { passive: true });
    },
    measureBigText() {
      const el = this.$refs.bigText;
      if (!el) return;
      this.bigTextSize = parseFloat(getComputedStyle(el).fontSize);
    },
    onScroll() {
      // Once entered, siteHeader owns the logo's compact state.
      if (this.entered) return;
      this.measureBigText();
      const section = this.$refs.heroSection;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const sectionHeight = section.offsetHeight;
      const viewportHeight = window.innerHeight;
      const scrollable = sectionHeight - viewportHeight;
      const scrolled = -rect.top;

      // Any scroll gesture enters the hero using the same transition as a click.
      if (scrolled > 0) {
        this.enterIntro(true);
        return;
      }

      this.progress =
        scrollable > 0
          ? Math.max(0, Math.min(1, scrolled / scrollable))
          : 0;
      this.navVisible = this.progress >= 0.82;
      if (this.progress >= 0.98) this.enterIntro(true);
    },
    enterIntro(clicked = true) {
      if (this.entered) return;
      this.entered = true;
      this.$store.intro.entered = true;
      markIntroSeen();
      window.setTimeout(() => {
        this.$store.intro.ready = true;
        document.documentElement.classList.remove("overflow-hidden");
      }, 1200);
      this.clicked = clicked;
      this.progress = 1;
      this.navVisible = clicked || this.progress >= 0.82;
    },
    get bigTextStyle() {
      return { opacity: 1 };
    },
    get introLayerStyle() {
      return {
        opacity: this.entered
          ? 0
          : Math.max(0, 1 - Math.max(0, this.progress - 0.55) / 0.2),
      };
    },
    get introImageStyle() {
      return { opacity: 1 };
    },
    get finalStyle() {
      if (this.clicked) {
        return { opacity: 1 };
      }
      return {
        opacity: this.entered
          ? 1
          : Math.max(0, Math.min(1, (this.progress - 0.82) / 0.16)),
      };
    },
  }));

  Alpine.data("heroIntro2", () => ({
    progress: 0,
    minFontSize: 0,
    maxFontSize: 0,
    _ticking: false,
    init() {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      if (reduced) {
        this.progress = 1;
        return;
      }
      this.computeFontSizes();
      this.onScroll();
      this._onScroll = () => {
        if (!this._ticking) {
          requestAnimationFrame(() => {
            this.onScroll();
            this._ticking = false;
          });
          this._ticking = true;
        }
      };
      window.addEventListener("scroll", this._onScroll, { passive: true });
      window.addEventListener("resize", () => {
        this.computeFontSizes();
        this._onScroll();
      }, { passive: true });
    },
    computeFontSizes() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // "Klanmedic" (9 chars) at Fraunces 700, letter-spacing -0.04em
      // width ≈ 4.14 * fontSize; height = fontSize * 0.85
      const forWidth = vw / 4.14;
      const forHeight = vh / 0.85;
      this.maxFontSize = Math.max(forWidth, forHeight) * 1.05;
      this.minFontSize = vw * 0.08;
    },
    onScroll() {
      const section = this.$refs.hero2Section;
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const sectionHeight = section.offsetHeight;
      const viewportHeight = window.innerHeight;
      const scrollable = sectionHeight - viewportHeight;
      const scrolled = -rect.top;
      this.progress =
        scrollable > 0
          ? Math.max(0, Math.min(1, scrolled / scrollable))
          : 0;
    },
    get textStyle() {
      const p = this.progress;
      const scaleP = Math.min(1, p / 0.5);
      const fontSize =
        this.minFontSize + scaleP * (this.maxFontSize - this.minFontSize);
      const opacity = p < 0.65 ? 1 : Math.max(0, 1 - (p - 0.65) / 0.15);
      return {
        fontSize: `${fontSize}px`,
        opacity,
      };
    },
    get sageStyle() {
      const p = this.progress;
      if (p < 0.5) return { opacity: 1 };
      return { opacity: Math.max(0, 1 - (p - 0.5) / 0.15) };
    },
    get heroStyle() {
      const p = this.progress;
      return {
        opacity: Math.max(0, Math.min(1, (p - 0.7) / 0.3)),
      };
    },
  }));

  // Team: portrait strips, in three tiers (see the CSS comment):
  //   - below sm: a centered scroll-snap carousel of cards. The card nearest
  //     the middle is the "open" one (it enlarges, true color).
  //   - sm to lg: thin strips with one wide open strip, in a row that does not
  //     fit. The row is moved by this component only (no native scroll or
  //     snap: the snap points would follow the strip widths, which change as a
  //     strip opens, and a small swipe could snap past the end). A sideways
  //     swipe (touch drag or trackpad) follows the finger, then opens the next
  //     or previous strip (a longer swipe skips one strip per strip width).
  //     Opening a strip (tap, swipe, auto-advance) glides it to the left edge
  //     while it widens, so it never jumps. The row ends flush with the page
  //     padding (no empty space after the last strip), so the last strips
  //     cannot reach the left edge: they open with the row at its end.
  //   - lg+: a horizontal accordion that fits; hover opens a strip after a
  //     short intent delay on pointer devices, click and focus always do.
  // Every width auto-advances every 6 s while the strips are on screen. It
  // pauses while the pointer or focus is inside and while the tab is hidden,
  // stops for good after any explicit choice (tap, swipe, dot, key focus) and
  // never runs under prefers-reduced-motion. Portraits are square AVIFs in
  // src/images/team/. Roles are placeholders until the real ones are known.
  Alpine.data("teamStrips", () => ({
    open: 0,
    // wide: sm and up (strips); fits: lg and up (the whole row fits).
    wide: false,
    fits: false,
    _intent: null,
    _timer: null,
    _raf: 0,
    _pinRaf: 0,
    _drag: null,
    _dragEndAt: 0,
    _wheel: null,
    _wheelSum: 0,
    _wheelTimer: null,
    _paused: false,
    _stopped: false,
    _visible: false,
    _lockUntil: 0,
    _reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    people: [
      { name: "Ana Kristina", image: "ana-kristina" },
      { name: "Eneja Kožuh", image: "eneja-kozuh" },
      { name: "Julija Živec", image: "julija-zivec" },
      { name: "Lucija Klančič", image: "lucija-klancic" },
      { name: "Marko Klančič", image: "marko-klancic" },
      { name: "Meta Živič", image: "meta-zivic" },
      { name: "Nataša Čibej", image: "natasa-cibej" },
    ].map((person) => ({
      ...person,
      role: "Funkcija",
      bio: "Kratek opis: področje dela, izobrazba in pristop k pacientom.",
      src: `./src/images/team/${person.image}.avif`,
    })),
    init() {
      const strips = window.matchMedia("(min-width: 40rem)");
      const fits = window.matchMedia("(min-width: 64rem)");
      this.wide = strips.matches;
      this.fits = fits.matches;
      const resync = () => {
        this.wide = strips.matches;
        this.fits = fits.matches;
        this._lockUntil = 0;
        // Layout changed: bring the open card or strip back into place.
        this.$nextTick(() => this.goTo(this.open, false));
      };
      strips.addEventListener("change", resync);
      fits.addEventListener("change", resync);
      if (this._reduced) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          this._visible = entry.isIntersecting;
          this._sync();
        },
        { threshold: 0.5 }
      );
      this.$nextTick(() => observer.observe(this.$refs.track));
      document.addEventListener("visibilitychange", () => this._sync());
    },
    hover(index) {
      if (!window.matchMedia("(hover: hover) and (min-width: 64rem)").matches) return;
      window.clearTimeout(this._intent);
      this._intent = window.setTimeout(() => {
        this.open = index;
      }, 120);
    },
    cancel() {
      window.clearTimeout(this._intent);
    },
    // Click or focus on a card: an explicit choice.
    select(index) {
      if (Date.now() - this._dragEndAt < 400) return;
      window.clearTimeout(this._intent);
      this.stop();
      this.goTo(index);
    },
    // Opens a card or strip. Below lg it also moves the row (horizontally only,
    // so the page itself never moves) and ignores the resulting scroll events
    // for a moment so they do not overwrite the choice.
    goTo(index, smooth = true) {
      this.open = index;
      if (this.fits) return;
      const track = this.$refs.track;
      const cards = track ? track.querySelectorAll(".team-strip") : [];
      const card = cards[index];
      if (!card) return;
      const animate = smooth && !this._reduced;
      if (this.wide) {
        this._pin(track, cards, index, animate ? 600 : 0);
        return;
      }
      // Carousel: bring the card's center to the middle of the track (the
      // center does not move with the card's scale).
      const tr = track.getBoundingClientRect();
      const r = card.getBoundingClientRect();
      const left = track.scrollLeft + (r.left + r.width / 2) - (tr.left + track.clientWidth / 2);
      this._lockUntil = Date.now() + (animate ? 1200 : 100);
      track.scrollTo({ left, behavior: animate ? "smooth" : "auto" });
    },
    // Strips: keep strip `index` at the left edge while the strips resize.
    // The strip's position changes on every frame of the width transition (the
    // strip that closes may sit left of it), so the scroll position is
    // eased towards its live position instead of using one scrollTo().
    _pin(track, cards, index, duration) {
      window.cancelAnimationFrame(this._pinRaf);
      const pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
      // Clamped to the end of the row: the last strips cannot reach the left
      // edge, and an unclamped target would make the glide hit the end at
      // full speed and stop dead.
      const target = () => {
        const edge =
          track.scrollLeft + cards[index].getBoundingClientRect().left - track.getBoundingClientRect().left - pad;
        return Math.max(0, Math.min(track.scrollWidth - track.clientWidth, edge));
      };
      const start = track.scrollLeft;
      const tail = 150;
      const t0 = performance.now();
      this._lockUntil = Date.now() + duration + tail + 400;
      const step = (now) => {
        const elapsed = now - t0;
        const t = duration ? Math.min(1, elapsed / duration) : 1;
        track.scrollLeft = start + (target() - start) * (1 - Math.pow(1 - t, 3));
        if (elapsed < duration + tail) this._pinRaf = window.requestAnimationFrame(step);
      };
      this._pinRaf = window.requestAnimationFrame(step);
    },
    // The user scrolled the row.
    onScroll() {
      // Strips (sm and up) are moved by this component only; see dragMove.
      if (this.wide || Date.now() < this._lockUntil) return;
      // Carousel: the card nearest the middle is the open one, live.
      window.cancelAnimationFrame(this._raf);
      this._raf = window.requestAnimationFrame(() => {
        const track = this.$refs.track;
        const mid = track.getBoundingClientRect().left + track.clientWidth / 2;
        let best = 0;
        let bestDistance = Infinity;
        track.querySelectorAll(".team-strip").forEach((card, i) => {
          const r = card.getBoundingClientRect();
          const distance = Math.abs(r.left + r.width / 2 - mid);
          if (distance < bestDistance) {
            best = i;
            bestDistance = distance;
          }
        });
        this.open = best;
      });
    },
    // Strips (sm to lg): a sideways swipe moves the open strip by one, or by
    // one per strip width for a long swipe, then the glide in goTo() does the
    // rest. `distance` > 0 means the row was pulled forwards (towards the end).
    _step(distance) {
      const track = this.$refs.track;
      const cards = track.querySelectorAll(".team-strip");
      const last = cards.length - 1;
      // A fully closed strip plus the gap: the distance covered per person.
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      const pitch = Math.min(...[...cards].map((card) => card.getBoundingClientRect().width)) + gap;
      if (Math.abs(distance) < 24) return this.goTo(this.open);
      const n = Math.max(1, Math.round(Math.abs(distance) / pitch));
      this.goTo(Math.max(0, Math.min(last, this.open + Math.sign(distance) * n)));
    },
    _stripsTouch(event) {
      return this.wide && !this.fits && event.pointerType !== "mouse";
    },
    // Touch drag on the strip row (pointer events; touch-action: pan-y keeps
    // vertical page scrolling native). The row follows the finger.
    dragStart(event) {
      this.stop();
      if (!this._stripsTouch(event)) return;
      window.cancelAnimationFrame(this._pinRaf);
      this._drag = { id: event.pointerId, x: event.clientX, left: this.$refs.track.scrollLeft, moved: false };
    },
    dragMove(event) {
      const d = this._drag;
      if (!d || event.pointerId !== d.id) return;
      const dx = event.clientX - d.x;
      if (!d.moved && Math.abs(dx) < 8) return;
      d.moved = true;
      this.$refs.track.scrollLeft = d.left - dx;
    },
    dragEnd(event) {
      const d = this._drag;
      if (!d || event.pointerId !== d.id) return;
      this._drag = null;
      if (!d.moved) return;
      this._dragEndAt = Date.now();
      this._step(d.x - event.clientX);
    },
    dragCancel(event) {
      const d = this._drag;
      if (!d || event.pointerId !== d.id) return;
      this._drag = null;
      if (d.moved) {
        this._dragEndAt = Date.now();
        this.goTo(this.open);
      }
    },
    // A sideways wheel or trackpad swipe is an explicit choice; a vertical one
    // is just the page scrolling past. In the strips tier the row follows the
    // swipe and, once the wheel events (momentum included) stop, opens the next
    // or previous strip. The sum keeps growing at the end of the row, so the
    // last strips can be reached too.
    onWheel(event) {
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      this.stop();
      if (!this.wide || this.fits) return;
      event.preventDefault();
      const track = this.$refs.track;
      if (this._wheelTimer === null) {
        window.cancelAnimationFrame(this._pinRaf);
        this._wheel = track.scrollLeft;
      }
      const dx = event.deltaMode === 1 ? event.deltaX * 16 : event.deltaX;
      this._wheelSum += dx;
      track.scrollLeft = this._wheel + this._wheelSum;
      window.clearTimeout(this._wheelTimer);
      this._wheelTimer = window.setTimeout(() => {
        const sum = this._wheelSum;
        this._wheelTimer = null;
        this._wheelSum = 0;
        this._step(sum);
      }, 160);
    },
    // Auto-advance control.
    pause(on) {
      this._paused = on;
      this._sync();
    },
    stop() {
      this._stopped = true;
      this._lockUntil = 0;
      this._sync();
    },
    _sync() {
      window.clearInterval(this._timer);
      this._timer = null;
      if (this._reduced || this._stopped || this._paused || !this._visible || document.hidden) return;
      this._timer = window.setInterval(() => {
        this.goTo((this.open + 1) % this.people.length);
      }, 6000);
    },
  }));

  // Expandable subservice card grid used on storitve/*.html pages.
  // Items are passed inline from each page: x-data="subservices([...])".
  //
  // Interaction model: the selected card expands in place (it keeps its
  // row and becomes full-width) and the sibling cards glide out of the
  // way; the expanded panel then sits top-aligned just below the fixed
  // header. The card's own opacity is never cross-faded by Alpine
  // x-transition directives (the double fade caused the ghosting
  // flashes) — faces fade through CSS classes instead, and the layout
  // change is FLIP-animated in JS.
  //
  // NOTE: $el inside event handlers is the element the handler is on (a
  // card button), so the component root (the grid) is captured at init.
  Alpine.data("subservices", (items) => ({
    items,
    selected: null,
    shown: false,
    closing: false,
    reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    _root: null,
    _returnFocus: null,
    _scrollRaf: 0,
    _gen: 0,
    _animating: false,
    _settleTimer: 0,
    init() {
      this._root = this.$el;
      // A link to "#sub-<slug>" (search results, shared links) opens that
      // card: on load, and whenever the hash changes on this page. The
      // x-for cards render right after init, hence the deferred call. It is a
      // timeout rather than $nextTick on purpose: select() queues its own
      // $nextTick, and one queued from inside a $nextTick callback runs
      // before Alpine has applied the state change, so the panel would still
      // be hidden when select() measures where to scroll.
      window.addEventListener("hashchange", () => this.openFromHash());
      window.setTimeout(() => this.openFromHash(), 0);
      if (this.reduced) {
        this.shown = true;
        return;
      }
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.shown = true;
            observer.disconnect();
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(this.$el);
    },
    openFromHash() {
      const match = /^#sub-(.+)$/.exec(window.location.hash);
      if (!match) return;
      const index = this.items.findIndex((item) => item.slug === match[1]);
      if (index === -1) return;
      this.shown = true; // do not wait for the scroll reveal
      this.select(index);
    },
    isOpen(index) {
      return this.selected === index;
    },
    cards() {
      return Array.from(this._root.querySelectorAll("[data-card]"));
    },
    glideScroll(targetY) {
      const target = Math.max(0, targetY);
      window.cancelAnimationFrame(this._scrollRaf);
      if (this.reduced) {
        window.scrollTo(0, target);
        return;
      }
      const startY = window.scrollY;
      const delta = target - startY;
      if (Math.abs(delta) < 1) return;
      const duration = 1000;
      const started = performance.now();
      const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
      const step = (now) => {
        const p = Math.min(1, (now - started) / duration);
        window.scrollTo(0, startY + delta * ease(p));
        if (p < 1) this._scrollRaf = window.requestAnimationFrame(step);
      };
      this._scrollRaf = window.requestAnimationFrame(step);
    },
    // FLIP the grid reflow: every card's viewport rect is captured
    // before the state change; the returned callback runs in $nextTick —
    // after Alpine has applied the new layout, still before the next
    // paint. There:
    //   - sibling cards are inverted with translate(x, y) only, so they
    //     glide to their new slots on both axes (the old version saved
    //     just `.top`, which made horizontal moves jump);
    //   - the guard (the card being expanded/collapsed) flies from its
    //     old rect to the new one with translate+scale, pivoting on its
    //     top-left corner, above the siblings.
    // The inversions are applied synchronously before the next paint, so
    // the morphing card never flashes at full size. A short settle
    // window ignores new clicks, so quick selections cannot race the
    // flight, and stale flights are aborted through the generation
    // counter. Card content crossfades are CSS-only (`.card-face` /
    // `.panel-inner` keyed off the `.is-open` class).
    planFlip(guard) {
      if (this.reduced || !this._root || !guard) return null;
      const gen = (this._gen += 1);
      const rects = new Map(
        this.cards().map((card) => [card, card.getBoundingClientRect()])
      );
      const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
      const clear = () => {
        this.cards().forEach((card) => {
          card.style.transform = "";
          card.style.transition = "";
          card.style.transformOrigin = "";
          card.style.zIndex = "";
        });
        this._root.classList.remove("is-animating");
        this._animating = false;
      };
      return () => {
        if (gen !== this._gen) return;
        this._root.classList.add("is-animating");
        this._animating = true;
        const siblings = [];
        let shell = null;
        this.cards().forEach((card) => {
          const from = rects.get(card);
          const to = card.getBoundingClientRect();
          const dx = from.left - to.left;
          const dy = from.top - to.top;
          if (card === guard) {
            const sx = from.width / to.width;
            const sy = from.height / to.height;
            if (
              Math.abs(dx) + Math.abs(dy) < 1 &&
              Math.abs(1 - sx) < 0.01 &&
              Math.abs(1 - sy) < 0.01
            )
              return;
            shell = card;
            card.style.transformOrigin = "top left";
            card.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
            // Fly over the siblings (DOM paint order would otherwise put
            // the first card underneath the rest).
            card.style.zIndex = "30";
          } else {
            if (Math.abs(dx) + Math.abs(dy) < 1) return;
            siblings.push(card);
            card.style.transform = `translate(${dx}px, ${dy}px)`;
          }
        });
        void this._root.offsetWidth; // commit the inversions
        window.requestAnimationFrame(() => {
          if (gen !== this._gen) return;
          if (shell) {
            shell.style.transition = `transform 880ms ${ease}`;
            shell.style.transform = "";
          }
          siblings.forEach((card) => {
            card.style.transition = `transform 880ms ${ease}`;
            card.style.transform = "";
          });
        });
        window.clearTimeout(this._settleTimer);
        this._settleTimer = window.setTimeout(() => {
          if (gen !== this._gen) return;
          clear();
        }, 1000);
      };
    },
    select(index) {
      if (this.isOpen(index) || this._animating || this.closing) return;
      const card = this.cards()[index];
      if (!card) return;
      if (this.selected === null) this._returnFocus = document.activeElement;
      const finishFlip = this.planFlip(card);
      this.selected = index;
      const panel = card.querySelector(".sub-panel");
      if (!panel) return;
      const land = (framesLeft) => {
        if (this.selected !== index) return;
        // Right after a page load (a search result or shared link) the
        // x-show update can still be pending here. A hidden panel has no
        // position to scroll to, so wait for it to be laid out.
        if (panel.offsetParent === null && framesLeft > 0) {
          window.requestAnimationFrame(() => land(framesLeft - 1));
          return;
        }
        panel.focus({ preventScroll: true });
        // Document-space target measured before the flight: transforms
        // and scroll never change layout coordinates, so the flight and
        // the glide can run together and still land top-aligned with the
        // viewport, just below the fixed header. It is read from offsetTop
        // (layout) rather than getBoundingClientRect(), which would include
        // the card's reveal transform (translateY) while the cards are
        // still fading in after a page load.
        let top = 0;
        for (let el = panel; el; el = el.offsetParent) top += el.offsetTop;
        finishFlip?.();
        this.glideScroll(top - 88);
      };
      this.$nextTick(() => land(10));
    },
    // Close uses the same FLIP as open, in reverse. Keep the expanded
    // panel visible but out of flow while the grid returns to its compact
    // layout, so it can crossfade over the compact face during the flight.
    // The page then glides so the closed card is centered in the area
    // below the fixed header.
    close() {
      if (this.selected === null || this._animating || this.closing) return;
      const card = this.cards()[this.selected];
      if (!card) return;
      const finishFlip = this.planFlip(card);
      if (!this.reduced) {
        this.closing = true;
        card.classList.add("is-closing");
      }
      this.selected = null;
      this.$nextTick(() => {
        // Measure before finishFlip() applies its inversion transforms, so
        // the rect is the card's final compact layout box.
        const rect = card.getBoundingClientRect();
        const header = 88; // fixed header height, same offset select() uses
        const target =
          window.scrollY +
          rect.top +
          rect.height / 2 -
          (header + (window.innerHeight - header) / 2);
        finishFlip?.();
        const el = this._returnFocus;
        this._returnFocus = null;
        if (el && document.contains(el)) el.focus({ preventScroll: true });
        this.glideScroll(target);
        if (!this.reduced) {
          // Keep in sync with the close crossfade in input.css.
          window.setTimeout(() => {
            this.closing = false;
            card.classList.remove("is-closing");
          }, 450);
        }
      });
    },
  }));

  // Easing of the accordion panels' height transition (input.css), so the page
  // scroll that centres an opened row can move in step with the panels.
  const cubicBezier = (x1, y1, x2, y2) => {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t;
    const sy = (t) => ((ay * t + by) * t + cy) * t;
    return (x) => {
      let lo = 0, hi = 1, t = x;
      for (let i = 0; i < 24; i++) {
        const d = sx(t) - x;
        if (Math.abs(d) < 1e-5) break;
        if (d > 0) hi = t; else lo = t;
        t = (lo + hi) / 2;
      }
      return sy(t);
    };
  };
  const panelEase = cubicBezier(0.22, 1, 0.36, 1);

  // Accordion list used for the sub-services on storitve/estetika/*.html and
  // storitve/zobozdravstvo/*.html. Same item shape as `subservices`, except
  // that `long` may also be an array of paragraphs (the zobozdravstvo pages
  // render it that way). One row is open at a time, and the first
  // is open on load. `shown` is the slug whose photo is displayed: from lg the
  // photos are stacked in a sticky frame beside the list and the open row's
  // fades in (closing a row keeps its photo up); below lg the open row shows
  // its own `img` under its text, small and centred. Photos are prepared at
  // 4:3, the shape of every frame; an optional `focus` ("50% 30%") sets
  // object-position if a photo needs help staying in frame (default: centre).
  // Rows show only their title. Opening a row (click, or a
  // link to "#sub-<slug>" from search results or a shared link, on load and on
  // hashchange) scrolls it to the centre of the visible screen, so it never
  // opens off screen; slugs must stay stable.
  Alpine.data("subserviceList", (items) => ({
    items,
    open: null,
    shown: null,
    reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    init() {
      const slug = this.slugFromHash();
      this.open = this.shown = slug ?? this.items[0]?.slug ?? null;
      if (slug) {
        // The rows exist once x-for has rendered and the fonts have settled;
        // the layout is already final then (a row that starts open does not
        // animate), so centre on the real geometry.
        (document.fonts?.ready ?? Promise.resolve()).then(() =>
          window.requestAnimationFrame(() => {
            const row = document.getElementById("sub-" + slug);
            if (row) this.centerNow(row);
          })
        );
      }
      window.addEventListener("hashchange", () => this.openFromHash());
    },
    isOpen(slug) {
      return this.open === slug;
    },
    toggle(slug) {
      if (this.isOpen(slug)) this.open = null;
      else this.openRow(slug);
    },
    slugFromHash() {
      const match = /^#sub-(.+)$/.exec(window.location.hash);
      const slug = match ? match[1] : null;
      return slug && this.items.some((item) => item.slug === slug) ? slug : null;
    },
    openFromHash() {
      const slug = this.slugFromHash();
      if (slug) this.openRow(slug);
    },
    // Opens a row and scrolls it to the centre of the visible area (between
    // the fixed header and the bottom of the window). Opening collapses the
    // open row, which moves everything below it, so the final layout is
    // predicted from the current one before the state changes, and the scroll
    // then runs with the panels' own easing: scroll and layout move as one
    // motion, with no shift-then-jump.
    openRow(slug) {
      const row = document.getElementById("sub-" + slug);
      if (!row) {
        this.open = this.shown = slug;
        return;
      }
      if (this.reduced) {
        // No transitions: the next frame already has the final layout.
        this.open = this.shown = slug;
        window.requestAnimationFrame(() => this.centerNow(row));
        return;
      }
      const h = (el) => el.getBoundingClientRect().height;
      const natural = (r) => r.querySelector(".sub-row-inner").scrollHeight;
      const rect = row.getBoundingClientRect();
      const rowGrow = natural(row) - h(row.querySelector(".sub-row-panel"));
      let top = rect.top;
      let docGrow = rowGrow;
      const prev =
        this.open && this.open !== slug
          ? document.getElementById("sub-" + this.open)
          : null;
      if (prev) {
        // the open row closes
        const drop = -h(prev.querySelector(".sub-row-panel"));
        docGrow += drop;
        // only a row above this one moves it
        if (prev.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING)
          top += drop;
      }
      const target = this.targetScroll(
        top,
        rect.height + rowGrow,
        document.documentElement.scrollHeight + docGrow
      );
      this.open = this.shown = slug;
      this.glide(target);
    },
    centerNow(row) {
      const r = row.getBoundingClientRect();
      this.glide(
        this.targetScroll(r.top, r.height, document.documentElement.scrollHeight)
      );
    },
    // The scroll position that puts a block (top in viewport coordinates and
    // height, both in the final layout) in the middle of the visible area; if
    // it is taller than that, its top goes just under the header. Clamped to
    // what the page can scroll.
    targetScroll(top, height, docHeight) {
      const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 80;
      const view = window.innerHeight;
      const room = view - header;
      const margin = 16;
      const y = window.scrollY;
      const target =
        height + 2 * margin <= room
          ? y + top + height / 2 - (header + room / 2)
          : y + top - (header + margin);
      return Math.max(0, Math.min(target, docHeight - view));
    },
    // Scrolls to `target` over the panels' transition (instantly under reduced
    // motion). Native scroll anchoring is switched off meanwhile so the two
    // don't both correct, and any wheel, touch or key input hands the scroll
    // back to the user. A new call cancels the previous one.
    glide(target) {
      this.releaseScroll?.();
      const start = window.scrollY;
      if (this.reduced || Math.abs(target - start) < 1) {
        window.scrollTo({ top: target, behavior: "instant" });
        return;
      }
      const root = document.documentElement;
      const t0 = performance.now();
      const types = ["wheel", "touchstart", "keydown"];
      let frame = 0;
      const stop = () => {
        window.cancelAnimationFrame(frame);
        root.style.overflowAnchor = "";
        for (const type of types) window.removeEventListener(type, stop);
        this.releaseScroll = null;
      };
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 450);
        window.scrollTo({
          top: start + (target - start) * panelEase(k),
          behavior: "instant",
        });
        if (k < 1) frame = window.requestAnimationFrame(step);
        else stop();
      };
      root.style.overflowAnchor = "none";
      for (const type of types)
        window.addEventListener(type, stop, { passive: true });
      this.releaseScroll = stop;
      frame = window.requestAnimationFrame(step);
    },
  }));
});

