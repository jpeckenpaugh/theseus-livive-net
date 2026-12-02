// The Theseus Library — a browsable, simulation-linked archive.
// No framework, no build step. All card text is inserted with textContent.

const LIBRARY_DATA_URL = new URL("./data/library.json", import.meta.url);
const DOCUMENTS_DATA_URL = new URL("./data/documents.json", import.meta.url);

const KIND_LABELS = {
  primary: "Primary",
  secondary: "Secondary",
  replica: "Replica",
};

const KIND_LEGEND = [
  ["primary", "Primary source"],
  ["secondary", "Secondary source"],
  ["replica", "Replica / reconstruction"],
];

const mountTokens = new WeakMap();

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function kindLabel(kind) {
  return KIND_LABELS[kind] || "Secondary";
}

function compactSource(source) {
  return String(source || "")
    .replace(
      "Shannon, Presentation of a Maze-Solving Machine (1951 Macy conference)",
      "Shannon 1951"
    )
    .replace("Shannon 1951, Macy conference", "Shannon 1951")
    .replace("Shannon 1951 transcript, Theseus project", "Shannon 1951 transcript")
    .replace("Theseus project, apparatus notes", "Apparatus notes")
    .replace("Theseus project, reference survey", "Reference survey")
    .replace("Theseus project, source provenance", "Source provenance")
    .replace("Theseus project, audio provenance", "Audio provenance")
    .replace("Theseus project, README", "Project README")
    .replace("Electrical Engineering, July 1952", "Electrical Engineering 1952")
    .replace("Popular Science, March 1952", "Popular Science 1952")
    .replace("MIT Museum, object 2007.030.001", "MIT Museum 2007.030.001")
    .replace(
      "MIT Technology Review (2018), on the 1952 Bell Labs film",
      "MIT Technology Review 2018"
    )
    .replace("Cyberneticzoo, 1952 Theseus page", "Cyberneticzoo");
}

function kindBadge(kind) {
  const safeKind = KIND_LABELS[kind] ? kind : "secondary";
  return el("span", `lib-kind lib-kind--${safeKind}`, kindLabel(safeKind));
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

function buildStateView({ title, message, onClose, onRetry, loading = false }) {
  const library = el("div", "library");
  library.setAttribute("role", "region");
  library.setAttribute("aria-label", "The Theseus Library");

  const state = el("div", "lib-state");
  const panel = el("div", "lib-state-panel");
  panel.append(el("p", "lib-eyebrow", "Bell Labs · Archive · 1950–"));
  panel.append(el("h2", "lib-state-title", title));
  panel.append(el("p", "lib-state-message", message));

  if (loading) {
    const loader = el("div", "lib-state-loader");
    loader.setAttribute("aria-hidden", "true");
    loader.append(el("span", "lib-state-loader-bar"));
    panel.append(loader);
    panel.setAttribute("aria-busy", "true");
  }

  const actions = el("div", "lib-state-actions");
  const back = el("button", "lib-back", "← Back to title");
  back.type = "button";
  back.addEventListener("click", () => onClose?.());
  actions.append(back);

  if (onRetry) {
    const retry = el("button", "lib-retry", "Try again");
    retry.type = "button";
    retry.addEventListener("click", onRetry);
    actions.append(retry);
  }

  panel.append(actions);
  state.append(panel);
  library.append(state);
  return library;
}

function buildChip(id, label, active, onSelect) {
  const chip = el("button", "lib-chip", label);
  chip.type = "button";
  chip.dataset.section = id;
  chip.setAttribute("aria-pressed", String(active));
  chip.addEventListener("click", () => onSelect(id));
  return chip;
}

function buildCard(card, sectionTitle, onOpen) {
  const button = el("button", "lib-card");
  button.type = "button";
  button.dataset.cardId = card.id;
  button.dataset.section = card.section;
  button.dataset.related = (card.related || []).join(" ");
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute(
    "aria-label",
    `Open card: ${card.title}. ${kindLabel(card.kind)}; ${card.source}.`
  );

  if (card.image) {
    const image = document.createElement("img");
    image.className = "lib-card-thumb";
    image.src = card.image;
    image.alt = card.imageAlt || "";
    image.loading = "lazy";
    image.decoding = "async";
    image.addEventListener("error", () => image.remove(), { once: true });
    button.append(image);
  }

  const top = el("span", "lib-card-top");
  top.append(kindBadge(card.kind));
  top.append(
    el(
      "span",
      "lib-card-source",
      card.page
        ? `${compactSource(card.source)} · p. ${card.page}`
        : compactSource(card.source)
    )
  );
  button.append(top);

  button.append(el("span", "lib-card-title", card.title));

  if (card.quote) {
    button.append(el("span", "lib-card-quote", `“${card.quote}”`));
  }

  const foot = el("span", "lib-card-foot");
  const tags = el("span", "lib-card-tags");
  (card.tags || []).slice(0, 3).forEach((tag) => {
    tags.append(el("span", "lib-card-tag", tag));
  });
  if (card.voice?.audio) {
    tags.append(el("span", "lib-card-tag lib-card-tag--audio", "voice"));
  } else if (card.audio) {
    tags.append(el("span", "lib-card-tag lib-card-tag--audio", "audio"));
  }
  foot.append(tags);
  foot.append(el("span", "lib-card-open", "Open →"));
  button.append(foot);

  button.addEventListener("click", () => onOpen(card, button, sectionTitle));
  return button;
}

function buildLibrary(data, onClose, { signal, documents = [] } = {}) {
  const sections = data.sections;
  const cards = data.cards;
  const sectionTitleById = new Map(sections.map((section) => [section.id, section.title]));
  const knownSections = new Set(sectionTitleById.keys());
  const cardById = new Map(cards.map((card) => [card.id, card]));
  const docsById = new Map(documents.map((document) => [document.id, document]));

  const library = el("div", "library");
  library.setAttribute("role", "region");
  library.setAttribute("aria-label", "The Theseus Library");

  const header = el("header", "lib-header");
  const headerTop = el("div", "lib-header-top");

  const titleBlock = el("div", "lib-title-block");
  titleBlock.append(el("p", "lib-eyebrow", "Bell Labs · Archive · 1950–"));
  const title = el("h2", "lib-title", "The Theseus Library");
  title.tabIndex = -1;
  titleBlock.append(title);
  titleBlock.append(
    el(
      "p",
      "lib-subtitle",
      "Relays, a magnet, and a remembered path — primary sources, photographs, and the afterlife of Shannon's maze-solving mouse."
    )
  );

  const legend = el("div", "lib-legend");
  legend.append(el("span", "lib-legend-label", "Source type"));
  KIND_LEGEND.forEach(([kind, label]) => {
    const item = el("span", "lib-legend-item");
    item.append(el("span", `lib-legend-dot lib-legend-dot--${kind}`));
    item.append(el("span", "", label));
    legend.append(item);
  });
  titleBlock.append(legend);

  const actions = el("div", "lib-header-actions");
  const back = el("button", "lib-back", "← Back to title");
  back.type = "button";
  back.setAttribute("aria-label", "Close the library and return to the title screen");
  back.addEventListener("click", () => onClose?.());
  actions.append(back);

  headerTop.append(titleBlock, actions);

  const controls = el("div", "lib-controls");
  const searchLabel = el("label", "lib-search");
  const searchIcon = el("span", "lib-search-icon", "⌕");
  searchIcon.setAttribute("aria-hidden", "true");
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "lib-search-input";
  searchInput.placeholder = "Search titles, quotes, tags…";
  searchInput.setAttribute("aria-label", "Search the library");
  searchInput.autocomplete = "off";
  searchInput.spellcheck = false;
  searchLabel.append(searchIcon, searchInput);

  const chips = el("div", "lib-chips");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "Filter cards by section");

  const countEl = el("p", "lib-count");
  countEl.setAttribute("role", "status");
  countEl.setAttribute("aria-live", "polite");

  controls.append(searchLabel, chips, countEl);
  header.append(headerTop, controls);

  const scroll = el("div", "lib-scroll");
  const main = el("main", "lib-main");
  const empty = el("div", "lib-empty");
  empty.hidden = true;
  empty.setAttribute("role", "status");
  const emptyTitle = el("p", "lib-empty-title", "No cards match.");
  const emptyMessage = el("p", "lib-empty-message", "Try a different search or section.");
  empty.append(emptyTitle, emptyMessage);

  const state = {
    activeSection: "all",
    query: "",
    total: cards.length,
    sectionEntries: [],
    chipEls: new Map(),
    countEl,
    empty,
    emptyTitle,
    emptyMessage,
    visibleCards: [],
  };

  const selectSection = (id) => {
    state.activeSection = id;
    applyFilters();
    if (id !== "all") {
      const entry = state.sectionEntries.find((item) => item.section.id === id);
      entry?.element.scrollIntoView({ block: "start" });
    }
  };

  chips.append(buildChip("all", "All cards", true, selectSection));
  state.chipEls.set("all", chips.lastElementChild);
  sections.forEach((section) => {
    chips.append(buildChip(section.id, section.title, false, selectSection));
    state.chipEls.set(section.id, chips.lastElementChild);
  });

  sections.forEach((section, index) => {
    const sectionEl = el("section", "lib-section");
    sectionEl.id = `lib-section-${section.id}`;
    sectionEl.dataset.section = section.id;

    const sectionCards = cards.filter((card) => card.section === section.id);
    const sectionHead = el("div", "lib-section-head");
    sectionHead.append(
      el("span", "lib-section-num", String(index + 1).padStart(2, "0"))
    );
    const sectionCopy = el("div", "lib-section-copy");
    sectionCopy.append(el("h3", "lib-section-title", section.title));
    if (section.blurb) {
      sectionCopy.append(el("p", "lib-section-blurb", section.blurb));
    }
    const sectionCount = el(
      "span",
      "lib-section-count",
      plural(sectionCards.length, "card", "cards")
    );
    sectionHead.append(sectionCopy, sectionCount);

    const grid = el("div", "lib-grid");
    const cardEntries = [];

    sectionCards.forEach((card) => {
      const cardEl = buildCard(card, section.title, openDetail);
      card.searchText = normalize(
        [
          card.title,
          card.quote,
          card.body,
          card.source,
          card.page,
          (card.tags || []).join(" "),
          (card.related || []).join(" "),
          section.title,
        ].join(" ")
      );
      cardEntries.push({ card, element: cardEl });
      grid.append(cardEl);
    });

    sectionEl.append(sectionHead, grid);
    main.append(sectionEl);
    state.sectionEntries.push({
      section,
      element: sectionEl,
      cards: cardEntries,
      countEl: sectionCount,
    });
  });

  // Cards with an unknown section are kept rather than silently dropped.
  const orphans = cards.filter((card) => !knownSections.has(card.section));
  if (orphans.length) {
    const sectionEl = el("section", "lib-section");
    const sectionHead = el("div", "lib-section-head");
    sectionHead.append(
      el("span", "lib-section-num", String(sections.length + 1).padStart(2, "0"))
    );
    const sectionCopy = el("div", "lib-section-copy");
    sectionCopy.append(el("h3", "lib-section-title", "Other material"));
    const orphanCount = el(
      "span",
      "lib-section-count",
      plural(orphans.length, "card", "cards")
    );
    sectionHead.append(sectionCopy, orphanCount);
    const grid = el("div", "lib-grid");
    const cardEntries = [];
    orphans.forEach((card) => {
      const cardEl = buildCard(card, "Other material", openDetail);
      card.searchText = normalize(
        [card.title, card.quote, card.body, card.source, (card.tags || []).join(" ")].join(" ")
      );
      cardEntries.push({ card, element: cardEl });
      grid.append(cardEl);
    });
    sectionEl.append(sectionHead, grid);
    main.append(sectionEl);
    state.sectionEntries.push({
      section: { id: "__other", title: "Other material" },
      element: sectionEl,
      cards: cardEntries,
      countEl: orphanCount,
    });
  }

  main.append(empty);
  scroll.append(main);
  library.append(header, scroll);

  function applyFilters() {
    const query = normalize(state.query);
    let visible = 0;
    state.visibleCards = [];

    state.sectionEntries.forEach((entry) => {
      let inSection = 0;
      entry.cards.forEach(({ card, element }) => {
        const sectionMatch =
          state.activeSection === "all" ||
          card.section === state.activeSection ||
          (state.activeSection === "all" && entry.section.id === "__other");
        const searchMatch = !query || card.searchText.includes(query);
        const show = sectionMatch && searchMatch;
        element.hidden = !show;
        if (show) {
          inSection += 1;
          state.visibleCards.push(card);
        }
      });
      entry.element.hidden = inSection === 0;
      entry.countEl.textContent = plural(inSection, "card", "cards");
      visible += inSection;
    });

    state.chipEls.forEach((chip, id) => {
      chip.setAttribute("aria-pressed", String(id === state.activeSection));
    });

    const filtered = state.activeSection !== "all" || Boolean(query);
    state.countEl.textContent = filtered
      ? `${visible} of ${state.total} cards`
      : `${plural(state.total, "card", "cards")} · ${plural(
          sections.length,
          "section",
          "sections"
        )}`;

    state.empty.hidden = visible !== 0;
    if (visible === 0) {
      state.emptyTitle.textContent = query
        ? `No cards match “${state.query.trim()}”.`
        : "No cards in this section.";
      state.emptyMessage.textContent = query
        ? "Try a different word, a tag such as “memory” or “replica”, or clear the filters."
        : "Choose another section from the filter chips above.";
    }
  }

  searchInput.addEventListener("input", () => {
    state.query = searchInput.value;
    applyFilters();
  });

  const sectionLabelFor = (card) =>
    sectionTitleById.get(card.section) || "Archive";

  function relatedFor(card, limit = 3) {
    const relatedTags = new Set(card.related || []);
    const tags = new Set(card.tags || []);
    return cards
      .filter((candidate) => candidate.id !== card.id)
      .map((candidate) => {
        let score = 0;
        for (const tag of candidate.related || []) {
          if (relatedTags.has(tag)) score += 3;
        }
        for (const tag of candidate.tags || []) {
          if (tags.has(tag)) score += 1;
        }
        if (candidate.section === card.section) score += 1;
        return { candidate, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => entry.candidate);
  }

  function decodePart(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  function parseRoute() {
    const raw = window.location.hash;
    if (!raw.startsWith("#library/")) return null;
    const rest = raw.slice("#library/".length);
    if (rest.startsWith("doc/")) {
      const parts = rest.slice(4).split("/");
      const id = decodePart(parts.shift() || "");
      if (!id) return null;
      return {
        type: "doc",
        id,
        anchor: parts.length ? decodePart(parts.join("/")) : null,
      };
    }
    if (rest.startsWith("film/")) {
      const parts = rest.slice(5).split("/");
      const id = decodePart(parts.shift() || "");
      if (!id) return null;
      const time = Number(parts.shift() || 0);
      return {
        type: "film",
        id,
        time: Number.isFinite(time) && time > 0 ? Math.floor(time) : 0,
      };
    }
    if (!rest) return null;
    return { type: "card", id: decodePart(rest.split("/")[0]) };
  }

  function setHash(cardId, replace) {
    try {
      if (cardId) {
        const hash = `#library/${encodeURIComponent(cardId)}`;
        if (replace) history.replaceState({ libraryCard: cardId }, "", hash);
        else history.pushState({ libraryCard: cardId }, "", hash);
      } else if (window.location.hash.startsWith("#library/")) {
        history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
    } catch {
      /* file:// or restricted history */
    }
  }

  function setDocHash(docId, anchor, replace) {
    try {
      const base = `#library/doc/${encodeURIComponent(docId)}`;
      const hash = anchor ? `${base}/${encodeURIComponent(anchor)}` : base;
      if (replace) history.replaceState({ libraryDoc: docId, anchor }, "", hash);
      else history.pushState({ libraryDoc: docId, anchor }, "", hash);
    } catch {
      /* file:// or restricted history */
    }
  }

  function setFilmHash(cardId, time, replace) {
    try {
      const base = `#library/film/${encodeURIComponent(cardId)}`;
      const hash = time > 0 ? `${base}/${Math.floor(time)}` : base;
      if (replace) history.replaceState({ libraryFilm: cardId, time }, "", hash);
      else history.pushState({ libraryFilm: cardId, time }, "", hash);
    } catch {
      /* file:// or restricted history */
    }
  }

  function filterLabel() {
    if (state.query.trim()) return `“${state.query.trim()}”`;
    if (state.activeSection !== "all") {
      return sectionTitleById.get(state.activeSection) || "Section";
    }
    return "All cards";
  }

  let dialog = null;
  let reader = null;
  let readerBody = null;
  let readerSection = null;
  let readerCount = null;
  let readerPrev = null;
  let readerNext = null;
  let readerLive = null;
  let readerRail = null;
  let readerRailLabel = null;
  let lastTrigger = null;
  let docView = null;
  let docContent = null;
  let docToc = null;
  let docTitle = null;
  let docEyebrow = null;
  let docDownloadMenu = null;
  let docContext = null;
  let filmView = null;
  let filmStage = null;
  let filmTitle = null;
  let filmEyebrow = null;
  let filmChapters = null;
  let filmContext = null;
  let filmFrame = null;
  let filmYoutubeLink = null;
  let filmArchiveLink = null;
  let voiceAudio = null;
  let tourButton = null;
  let tourDelaySelect = null;
  const tour = { active: false, timer: null, delay: 1800 };

  function updateTourUi() {
    if (!tourButton) return;
    tourButton.textContent = tour.active ? "Stop auto tour" : "Play all cards";
    tourButton.setAttribute("aria-pressed", String(tour.active));
    tourButton.classList.toggle("is-active", tour.active);
  }

  function stopVoice() {
    if (!voiceAudio) return;
    voiceAudio.pause();
  }

  function stopTour({ resetAudio = true } = {}) {
    tour.active = false;
    if (tour.timer) {
      window.clearTimeout(tour.timer);
      tour.timer = null;
    }
    if (resetAudio) {
      stopVoice();
      if (voiceAudio) voiceAudio.currentTime = 0;
    }
    updateTourUi();
  }

  function playVoice() {
    if (!voiceAudio || !reader) return;
    const card = cardById.get(reader.ids[reader.index]);
    if (!card?.voice?.audio) return;
    const started = voiceAudio.play();
    if (started?.catch) {
      started.catch(() => {
        if (tour.active) stopTour({ resetAudio: false });
      });
    }
  }

  function startTour() {
    if (!reader) return;
    tour.active = true;
    updateTourUi();
    const card = cardById.get(reader.ids[reader.index]);
    if (!card?.voice?.audio) {
      goToIndex(reader.index + 1, { keepTour: true });
      return;
    }
    playVoice();
  }

  function handleVoiceEnded() {
    if (!tour.active || !reader) return;
    if (tour.timer) window.clearTimeout(tour.timer);
    tour.timer = window.setTimeout(() => {
      tour.timer = null;
      if (!tour.active || !reader) return;
      if (reader.index >= reader.ids.length - 1) {
        stopTour({ resetAudio: false });
        return;
      }
      goToIndex(reader.index + 1, { keepTour: true });
    }, tour.delay);
  }

  function createDialog() {
    const modal = document.createElement("dialog");
    modal.className = "lib-dialog lib-reader-dialog lib-card-view";
    modal.setAttribute("aria-labelledby", "lib-detail-title");

    const shell = el("div", "lib-reader");
    const bar = el("header", "lib-reader-bar");
    const context = el("div", "lib-reader-context");
    const sectionLabel = el("span", "lib-reader-section");
    const countLabel = el("span", "lib-reader-count");
    context.append(sectionLabel, countLabel);

    const actions = el("div", "lib-reader-actions");
    const previous = el("button", "lib-reader-nav lib-reader-prev", "←");
    const next = el("button", "lib-reader-nav lib-reader-next", "→");
    const close = el("button", "lib-reader-close", "×");
    previous.type = "button";
    next.type = "button";
    close.type = "button";
    previous.setAttribute("aria-label", "Previous card");
    next.setAttribute("aria-label", "Next card");
    close.setAttribute("aria-label", "Close this card");
    previous.addEventListener("click", () => goDelta(-1));
    next.addEventListener("click", () => goDelta(1));
    close.addEventListener("click", () => closeDetail());
    actions.append(previous, next, close);
    bar.append(context, actions);

    const live = el("div", "lib-reader-live");
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");

    const body = el("div", "lib-reader-body");

    const footer = el("footer", "lib-reader-footer");
    const railLabel = el("span", "lib-reader-rail-label", "In this view");
    const rail = el("div", "lib-reader-rail");
    rail.setAttribute("role", "list");
    rail.setAttribute("aria-label", "Cards in this view");
    footer.append(railLabel, rail);

    shell.append(bar, live, body, footer);
    modal.append(shell);

    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeDetail();
    });
    modal.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeDetail();
    });
    modal.addEventListener("keydown", (event) => {
      // The shell also listens for Escape on document. Keep reader keys local.
      event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        closeDetail();
        return;
      }
      if (
        event.target.closest(
          'audio, video, input, textarea, select, [contenteditable="true"]'
        )
      ) {
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goDelta(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goDelta(1);
      } else if (event.key === "Home") {
        event.preventDefault();
        goToIndex(0);
      } else if (event.key === "End") {
        event.preventDefault();
        goToIndex(reader ? reader.ids.length - 1 : 0);
      }
    });

    let swipe = null;
    modal.addEventListener("pointerdown", (event) => {
      if (
        event.target.closest(
          "audio, video, .lib-reader-bar, .lib-reader-footer"
        )
      ) {
        return;
      }
      swipe = { x: event.clientX, y: event.clientY };
    });
    modal.addEventListener("pointerup", (event) => {
      if (!swipe) return;
      const dx = event.clientX - swipe.x;
      const dy = event.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        goDelta(dx > 0 ? -1 : 1);
      }
    });

    modal.addEventListener("close", () => {
      stopTour();
      const focusTarget =
        lastTrigger?.isConnected ? lastTrigger : library.querySelector(".lib-title");
      focusTarget?.focus?.({ preventScroll: true });
    });

    voiceAudio = document.createElement("audio");
    voiceAudio.className = "lib-voice-audio";
    voiceAudio.controls = true;
    voiceAudio.preload = "none";
    voiceAudio.addEventListener("ended", handleVoiceEnded);

    library.append(modal);
    dialog = modal;
    readerBody = body;
    readerSection = sectionLabel;
    readerCount = countLabel;
    readerPrev = previous;
    readerNext = next;
    readerLive = live;
    readerRail = rail;
    readerRailLabel = railLabel;
  }

  function renderReader() {
    if (!reader || !dialog) return;
    const id = reader.ids[reader.index];
    const card = cardById.get(id);
    if (!card) return;

    for (const audio of dialog.querySelectorAll("audio")) {
      audio.pause();
    }
    stopVoice();

    const sectionTitle = sectionLabelFor(card);
    readerSection.textContent = sectionTitle;
    readerCount.textContent = `${reader.index + 1} of ${reader.ids.length}`;
    readerRailLabel.textContent = `In this view · ${filterLabel()}`;

    const previousId = reader.ids[reader.index - 1];
    const nextId = reader.ids[reader.index + 1];
    readerPrev.disabled = !previousId;
    readerNext.disabled = !nextId;
    readerPrev.title = previousId
      ? `Previous: ${cardById.get(previousId)?.title || "card"}`
      : "First card";
    readerNext.title = nextId
      ? `Next: ${cardById.get(nextId)?.title || "card"}`
      : "Last card";

    const article = el(
      "article",
      `lib-detail${card.image ? "" : " lib-detail--no-media"}`
    );
    article.dataset.cardId = card.id;
    article.dataset.related = (card.related || []).join(" ");

    if (card.image) {
      const figure = el("figure", "lib-detail-media");
      const image = document.createElement("img");
      image.src = card.image;
      image.alt = card.imageAlt || "";
      image.decoding = "async";
      figure.append(image);
      if (card.imageCredit) {
        figure.append(el("figcaption", "lib-detail-credit", card.imageCredit));
      }
      article.append(figure);
    }

    const copy = el("div", "lib-detail-copy");
    const meta = el("div", "lib-detail-meta");
    meta.append(kindBadge(card.kind));
    meta.append(el("span", "lib-detail-section", sectionTitle));
    copy.append(meta);

    const title = el("h2", "lib-detail-title", card.title);
    title.id = "lib-detail-title";
    title.tabIndex = -1;
    copy.append(title);

    if (card.video?.youtube) {
      const watch = el("button", "lib-detail-watch");
      watch.type = "button";
      const icon = el("span", "lib-detail-watch-icon", "▶");
      icon.setAttribute("aria-hidden", "true");
      const label = el("span", "lib-detail-watch-label", "Watch the 1952 film");
      const meta = el(
        "span",
        "lib-detail-watch-meta",
        `${card.video.chapters?.length || 0} chapters · 5 min`
      );
      watch.append(icon, label, meta);
      watch.addEventListener("click", () => openFilm(card));
      copy.append(watch);
    }

    if (card.quote) {
      copy.append(el("blockquote", "lib-detail-quote", `“${card.quote}”`));
    }

    if (card.body) {
      copy.append(el("p", "lib-detail-text", card.body));
    }

    if (card.voice?.audio) {
      const voice = el("section", "lib-detail-voice");
      voice.setAttribute("aria-label", "Synthetic voice reading");
      const head = el("div", "lib-voice-head");
      head.append(el("span", "lib-detail-label", "Hear this card"));
      const badges = el("span", "lib-voice-badges");
      badges.append(el("span", "lib-audio-badge", "Synthetic"));
      badges.append(
        el("span", "lib-voice-duration", formatDuration(card.voice.duration))
      );
      head.append(badges);

      voiceAudio.src = card.voice.audio;
      voiceAudio.setAttribute(
        "aria-label",
        `Synthetic voice reading: ${card.title}`
      );
      voiceAudio.currentTime = 0;

      const tourBar = el("div", "lib-tour-bar");
      tourButton = el("button", "lib-tour-toggle");
      tourButton.type = "button";
      tourButton.addEventListener("click", () => {
        if (tour.active) stopTour();
        else startTour();
      });
      updateTourUi();

      const delayLabel = el("label", "lib-tour-delay");
      delayLabel.append(el("span", "", "Pause"));
      tourDelaySelect = document.createElement("select");
      [
        [1000, "1 sec"],
        [1800, "2 sec"],
        [3000, "3 sec"],
        [5000, "5 sec"],
      ].forEach(([value, label]) => {
        const option = document.createElement("option");
        option.value = String(value);
        option.textContent = label;
        option.selected = value === tour.delay;
        tourDelaySelect.append(option);
      });
      tourDelaySelect.setAttribute("aria-label", "Pause between cards");
      tourDelaySelect.addEventListener("change", () => {
        tour.delay = Number(tourDelaySelect.value) || 1800;
      });
      delayLabel.append(tourDelaySelect);
      tourBar.append(tourButton, delayLabel);

      voice.append(
        head,
        voiceAudio,
        el(
          "p",
          "lib-audio-note",
          "Synthetic reconstruction of Shannon's voice, cloned from the 1952 Bell Labs film. Reads the card title, quote, and description. Not a recording of these words."
        ),
        tourBar
      );
      copy.append(voice);
    }

    const source = el("div", "lib-detail-source");
    source.append(el("span", "lib-detail-label", "Source"));
    source.append(
      el(
        "span",
        "lib-detail-source-text",
        card.page ? `${card.source} · p. ${card.page}` : card.source
      )
    );
    copy.append(source);

    if (card.tags?.length) {
      const tags = el("div", "lib-detail-tags");
      tags.setAttribute("aria-label", "Tags");
      tags.append(el("span", "lib-detail-label", "Tags"));
      card.tags.forEach((tag) => tags.append(el("span", "lib-tag", tag)));
      copy.append(tags);
    }

    if (card.audio) {
      const audioBlock = el("section", "lib-detail-audio");
      const audioHead = el("div", "lib-detail-audio-head");
      audioHead.append(el("span", "lib-detail-label", "Audio"));
      audioHead.append(el("span", "lib-audio-badge", "Synthetic"));
      const audio = document.createElement("audio");
      audio.controls = true;
      audio.preload = "none";
      audio.src = card.audio;
      audio.setAttribute(
        "aria-label",
        "Synthetic voice reading of Shannon's 1951 talk"
      );
      audioBlock.append(
        audioHead,
        audio,
        el(
          "p",
          "lib-audio-note",
          card.audioNote ||
            "Synthetic reconstruction — not an actual recording of Claude Shannon."
        )
      );
      copy.append(audioBlock);
    }

    if (card.links?.length) {
      const links = el("div", "lib-detail-links");
      links.setAttribute("aria-label", "Further reading");
      card.links.forEach((link) => {
        if (link.doc) {
          if (!docsById.has(link.doc)) return;
          const button = el("button", "lib-detail-link lib-detail-link--doc", link.label);
          button.type = "button";
          button.addEventListener("click", () =>
            openDocument(link.doc, link.anchor, card.id)
          );
          const arrow = el("span", "lib-link-arrow", "→");
          arrow.setAttribute("aria-hidden", "true");
          button.append(arrow);
          links.append(button);
          return;
        }
        const anchor = el("a", "lib-detail-link", link.label);
        anchor.href = link.href;
        if (/^https?:/i.test(link.href)) {
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
        }
        const arrow = el("span", "lib-link-arrow", "↗");
        arrow.setAttribute("aria-hidden", "true");
        anchor.append(arrow);
        links.append(anchor);
      });
      copy.append(links);
    }

    const related = relatedFor(card);
    if (related.length) {
      const block = el("section", "lib-reader-related");
      const head = el("div", "lib-reader-related-head");
      head.append(el("span", "lib-detail-label", "Related"));
      head.append(el("span", "lib-reader-related-hint", "More from the archive"));
      const grid = el("div", "lib-related-grid");
      related.forEach((candidate) => {
        const button = el("button", "lib-related-card");
        button.type = "button";
        button.append(
          el(
            "span",
            "lib-related-source",
            `${kindLabel(candidate.kind)} · ${compactSource(candidate.source)}`
          )
        );
        button.append(el("span", "lib-related-title", candidate.title));
        button.addEventListener("click", () => goTo(candidate.id));
        grid.append(button);
      });
      block.append(head, grid);
      copy.append(block);
    }

    if (reader.index === reader.ids.length - 1 && state.activeSection !== "all") {
      const currentSectionIndex = sections.findIndex(
        (section) => section.id === card.section
      );
      const nextSection = sections
        .slice(currentSectionIndex + 1)
        .find((section) => cards.some((item) => item.section === section.id));
      if (nextSection) {
        const button = el(
          "button",
          "lib-reader-section-next",
          `Continue to ${nextSection.title} →`
        );
        button.type = "button";
        button.addEventListener("click", () => {
          closeDetail();
          selectSection(nextSection.id);
        });
        copy.append(button);
      }
    }

    article.append(copy);
    readerBody.replaceChildren(article);
    readerBody.scrollTop = 0;

    readerRail.replaceChildren();
    reader.ids.forEach((cardId, index) => {
      const item = cardById.get(cardId);
      if (!item) return;
      const button = el(
        "button",
        `lib-rail-item${index === reader.index ? " is-active" : ""}`
      );
      button.type = "button";
      button.dataset.cardId = cardId;
      button.setAttribute(
        "aria-label",
        `Card ${index + 1}: ${item.title}`
      );
      if (index === reader.index) button.setAttribute("aria-current", "true");
      button.append(
        el("span", "lib-rail-num", String(index + 1).padStart(2, "0")),
        el("span", "lib-rail-title", item.title)
      );
      button.addEventListener("click", () => goTo(cardId));
      readerRail.append(button);
    });
    requestAnimationFrame(() => {
      readerRail
        .querySelector(".is-active")
        ?.scrollIntoView({ block: "nearest", inline: "center" });
    });

    readerLive.textContent = `Card ${reader.index + 1} of ${reader.ids.length}: ${card.title}`;
    title.focus({ preventScroll: true });

    if (tour.active) {
      if (card.voice?.audio) {
        requestAnimationFrame(playVoice);
      } else if (reader.index < reader.ids.length - 1) {
        requestAnimationFrame(() => goToIndex(reader.index + 1, { keepTour: true }));
      } else {
        stopTour({ resetAudio: false });
      }
    }
  }

  function goToIndex(index, { keepTour = false } = {}) {
    if (!reader) return;
    if (index < 0 || index >= reader.ids.length) return;
    if (index === reader.index) return;
    if (!keepTour) stopTour();
    reader.index = index;
    const id = reader.ids[index];
    renderReader();
    setHash(id, true);
  }

  function goDelta(delta) {
    if (!reader) return;
    goToIndex(reader.index + delta);
  }

  function goTo(cardId) {
    if (!reader) return;
    let index = reader.ids.indexOf(cardId);
    if (index < 0) {
      reader.ids.splice(reader.index + 1, 0, cardId);
      index = reader.index + 1;
    }
    goToIndex(index);
  }

  function openDetail(card, trigger, sectionTitle, options = {}) {
    stopTour();
    const ids = state.visibleCards.map((item) => item.id);
    let index = ids.indexOf(card.id);
    if (index < 0) {
      ids.unshift(card.id);
      index = 0;
    }
    reader = { ids, index };
    lastTrigger = trigger || null;
    if (!dialog) createDialog();
    library.classList.add("is-card");
    header.inert = true;
    scroll.inert = true;
    renderReader();
    if (!dialog.open) {
      dialog.show();
      setHash(card.id, options.history === false);
    } else {
      setHash(card.id, true);
    }
  }

  function closeDetail({ history: updateHistory = true } = {}) {
    if (!dialog) return;
    stopTour();
    if (updateHistory) setHash(null, true);
    if (dialog.open) dialog.close();
    library.classList.remove("is-card");
    header.inert = false;
    scroll.inert = false;
    reader = null;
  }

  function formatBytes(bytes) {
    if (!bytes || bytes < 0) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  let docLoadToken = 0;

  function buildDocView() {
    const view = el("div", "lib-doc-view");
    view.hidden = true;

    const bar = el("header", "lib-doc-bar");
    const back = el("button", "lib-doc-back", "← Back");
    back.type = "button";
    back.addEventListener("click", () => closeDocument());

    const head = el("div", "lib-doc-head");
    const eyebrow = el("span", "lib-doc-eyebrow");
    const title = el("h2", "lib-doc-title");
    head.append(eyebrow, title);

    const actions = el("div", "lib-doc-actions");
    const download = el("details", "lib-download");
    const summary = el("summary", "lib-download-summary", "Download");
    const menu = el("div", "lib-download-menu");
    download.append(summary, menu);
    actions.append(download);

    bar.append(back, head, actions);

    const body = el("div", "lib-doc-body");
    const toc = el("aside", "lib-doc-toc");
    const tocTitle = el("span", "lib-doc-toc-title", "Contents");
    const nav = el("nav", "lib-doc-toc-nav");
    toc.append(tocTitle, nav);
    const content = el("article", "lib-doc-content");
    body.append(toc, content);

    view.append(bar, body);
    library.append(view);

    docView = view;
    docContent = content;
    docToc = nav;
    docTitle = title;
    docEyebrow = eyebrow;
    docDownloadMenu = menu;
  }

  function downloadLink(label, href, bytes, note) {
    const anchor = el("a", "lib-download-link");
    anchor.href = href;
    anchor.download = "";
    anchor.append(el("span", "lib-download-label", label));
    if (note) anchor.append(el("span", "lib-download-note", note));
    const size = formatBytes(bytes);
    if (size) anchor.append(el("span", "lib-download-size", size));
    return anchor;
  }

  function renderDocChrome(doc) {
    docTitle.textContent = doc.title;
    docEyebrow.textContent = doc.citation || "Archive document";

    docToc.replaceChildren();
    (doc.toc || []).forEach((entry) => {
      const button = el(
        "button",
        `lib-doc-toc-link lib-doc-toc-link--${entry.level}`
      );
      button.type = "button";
      button.textContent = entry.title;
      button.addEventListener("click", () => {
        scrollToDocAnchor(entry.id);
        setDocHash(doc.id, entry.id, true);
      });
      docToc.append(button);
    });

    docDownloadMenu.replaceChildren();
    docDownloadMenu.append(
      downloadLink("Markdown", doc.markdown, doc.markdownBytes, ".md")
    );
    docDownloadMenu.append(
      downloadLink("Reading PDF", doc.pdf, doc.pdfBytes, "generated")
    );
    if (doc.originalPdf) {
      docDownloadMenu.append(
        downloadLink(
          "Original scan",
          doc.originalPdf,
          doc.originalPdfBytes,
          "archival PDF"
        )
      );
    }
    if (doc.sourceUrl) {
      const source = el("a", "lib-download-link lib-download-link--source");
      source.href = doc.sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.append(el("span", "lib-download-label", "Source on GitHub"));
      source.append(el("span", "lib-download-note", "↗"));
      docDownloadMenu.append(source);
    }
    if (doc.rights) {
      docDownloadMenu.append(el("p", "lib-download-rights", doc.rights));
    }
  }

  function scrollToDocAnchor(anchor) {
    if (!docContent) return;
    const id = anchor || docContent.querySelector("h1, h2")?.id;
    if (!id) {
      docContent.scrollTop = 0;
      return;
    }
    let target = null;
    try {
      target = docContent.querySelector(`[id="${CSS.escape(id)}"]`);
    } catch {
      target = docContent.querySelector(`#${id}`);
    }
    if (!target) {
      docContent.scrollTop = 0;
      return;
    }
    target.scrollIntoView({ block: "start", behavior: "smooth" });
    target.classList.add("is-cited");
    window.setTimeout(() => target.classList.remove("is-cited"), 2400);
  }

  async function openDocument(docId, anchor, cardId, options = {}) {
    const doc = docsById.get(docId);
    if (!doc) return;
    stopTour();

    if (dialog?.open) {
      dialog.close();
      reader = null;
      library.classList.remove("is-card");
    }
    if (!docView) buildDocView();

    docContext = {
      doc,
      cardId: cardId || docContext?.cardId || null,
    };
    library.classList.add("is-doc");
    docView.hidden = false;
    header.inert = true;
    scroll.inert = true;
    const back = docView.querySelector(".lib-doc-back");
    if (back) {
      back.textContent = docContext.cardId
        ? "← Back to card"
        : "← Back to library";
    }
    renderDocChrome(doc);

    const token = ++docLoadToken;
    if (docContent.dataset.docId !== doc.id) {
      docContent.dataset.docId = doc.id;
      docContent.setAttribute("aria-busy", "true");
      docContent.innerHTML = '<p class="lib-doc-loading">Opening the document…</p>';
      try {
        const response = await fetch(doc.html, { cache: "no-cache" });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const fragment = await response.text();
        if (token !== docLoadToken) return;
        docContent.innerHTML = fragment;
      } catch (error) {
        if (token !== docLoadToken) return;
        docContent.innerHTML =
          '<p class="lib-doc-error">The document could not be loaded.</p>' +
          `<p><a href="${doc.pdf}" download>Download the reading PDF</a></p>`;
      } finally {
        if (token === docLoadToken) {
          docContent.setAttribute("aria-busy", "false");
        }
      }
    }

    scrollToDocAnchor(anchor);
    const target = options.history === false ? true : false;
    setDocHash(doc.id, anchor, target);
    requestAnimationFrame(() => {
      docView?.querySelector(".lib-doc-back")?.focus({ preventScroll: true });
    });
  }

  function closeDocument({ history: updateHistory = true, reopenCard = true } = {}) {
    if (!docView) return;
    if (updateHistory) {
      if (window.location.hash.startsWith("#library/doc/")) setHash(null, true);
      else if (docContext?.cardId) setHash(docContext.cardId, true);
    }
    docView.hidden = true;
    library.classList.remove("is-doc");
    library.classList.remove("is-card");
    header.inert = false;
    scroll.inert = false;
    const cardId = docContext?.cardId;
    docContext = null;
    if (reopenCard && cardId && cardById.has(cardId)) {
      const card = cardById.get(cardId);
      openDetail(card, null, null, { history: false });
      setHash(card.id, true);
    }
  }

  function buildFilmView() {
    const view = el("div", "lib-film-view");
    view.hidden = true;
    view.setAttribute("role", "region");
    view.setAttribute("aria-label", "Bell Labs film player");

    const bar = el("header", "lib-film-bar");
    const back = el("button", "lib-film-back", "← Back");
    back.type = "button";
    back.addEventListener("click", () => closeFilm());

    const head = el("div", "lib-film-head");
    const eyebrow = el("span", "lib-film-eyebrow", "Bell Labs · 1952 · film");
    const title = el("h2", "lib-film-title");
    head.append(eyebrow, title);

    const actions = el("div", "lib-film-actions");
    const youtube = el("a", "lib-film-external", "YouTube ↗");
    youtube.target = "_blank";
    youtube.rel = "noopener noreferrer";
    const archive = el("a", "lib-film-external", "Archive.org ↗");
    archive.target = "_blank";
    archive.rel = "noopener noreferrer";
    actions.append(youtube, archive);
    bar.append(back, head, actions);

    const body = el("div", "lib-film-body");
    const stage = el("div", "lib-film-stage");
    const chapters = el("div", "lib-film-chapters");
    chapters.setAttribute("role", "group");
    chapters.setAttribute("aria-label", "Film chapters");
    const note = el("p", "lib-film-note");
    note.append(
      document.createTextNode(
        "Streamed from YouTube’s privacy-enhanced player. The film is also available at "
      )
    );
    const archiveLink = el("a", "", "Archive.org");
    archiveLink.href = "https://archive.org/details/1952-claude-shannon-theseus-bell-labs";
    archiveLink.target = "_blank";
    archiveLink.rel = "noopener noreferrer";
    note.append(archiveLink, document.createTextNode("."));
    body.append(stage, chapters, note);
    view.append(bar, body);
    library.append(view);

    filmView = view;
    filmStage = stage;
    filmTitle = title;
    filmEyebrow = eyebrow;
    filmChapters = chapters;
    filmYoutubeLink = youtube;
    filmArchiveLink = archive;
    filmView.back = back;
  }

  function filmChapterForTime(video, time) {
    const chapters = video.chapters || [];
    let active = chapters[0] || null;
    for (const chapter of chapters) {
      if (chapter.t <= time) active = chapter;
    }
    return active;
  }

  function renderFilmChapters(card, time) {
    if (!filmChapters) return;
    filmChapters.replaceChildren();
    const chapters = card.video?.chapters || [];
    const active = filmChapterForTime(card.video || {}, time);
    chapters.forEach((chapter) => {
      const button = el(
        "button",
        `lib-film-chapter${active === chapter ? " is-active" : ""}`,
        chapter.label
      );
      button.type = "button";
      button.setAttribute("aria-pressed", String(active === chapter));
      button.addEventListener("click", () => loadFilm(card, chapter.t, true));
      filmChapters.append(button);
    });
    filmChapters.hidden = chapters.length === 0;
  }

  function loadFilm(card, time = 0, updateHash = false) {
    if (!card?.video?.youtube || !filmStage) return;
    const video = card.video;
    const url = new URL(
      `https://www.youtube-nocookie.com/embed/${encodeURIComponent(video.youtube)}`
    );
    url.searchParams.set("autoplay", "1");
    url.searchParams.set("rel", "0");
    url.searchParams.set("modestbranding", "1");
    url.searchParams.set("playsinline", "1");
    if (time > 0) url.searchParams.set("start", String(Math.floor(time)));

    const frame = document.createElement("iframe");
    frame.src = url.href;
    frame.title = video.title || `${card.title} — film`;
    frame.allow =
      "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.allowFullscreen = true;
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.loading = "eager";
    filmStage.replaceChildren(frame);
    filmFrame = frame;
    filmEyebrow.textContent = "Bell Labs · 1952 · film";
    filmTitle.textContent = video.title || card.title;

    if (filmYoutubeLink) {
      filmYoutubeLink.href = `https://www.youtube.com/watch?v=${encodeURIComponent(
        video.youtube
      )}${time > 0 ? `&t=${Math.floor(time)}s` : ""}`;
    }
    if (filmArchiveLink) filmArchiveLink.href = video.archive || filmArchiveLink.href;

    renderFilmChapters(card, time);
    if (updateHash) setFilmHash(card.id, time, true);
  }

  function openFilm(card, time = 0, options = {}) {
    if (!card?.video?.youtube) return;
    stopTour();
    if (dialog?.open) {
      dialog.close();
      reader = null;
      library.classList.remove("is-card");
    }
    if (docView && !docView.hidden) {
      docView.hidden = true;
      library.classList.remove("is-doc");
      docContext = null;
    }
    if (!filmView) buildFilmView();

    filmContext = { card, cardId: card.id };
    library.classList.add("is-film");
    filmView.hidden = false;
    header.inert = true;
    scroll.inert = true;
    filmView.back.textContent = "← Back to card";
    loadFilm(card, Math.max(0, Number(time) || 0));
    setFilmHash(card.id, Math.max(0, Math.floor(Number(time) || 0)), options.history === false);
    requestAnimationFrame(() => {
      filmView?.back?.focus({ preventScroll: true });
    });
  }

  function closeFilm({ history: updateHistory = true, reopenCard = true } = {}) {
    if (!filmView) return;
    const cardId = filmContext?.cardId;
    if (filmFrame) {
      filmFrame.src = "about:blank";
      filmFrame.remove();
      filmFrame = null;
    }
    filmStage?.replaceChildren();
    filmView.hidden = true;
    library.classList.remove("is-film");
    header.inert = false;
    scroll.inert = false;
    filmContext = null;

    if (updateHistory) {
      if (cardId) setHash(cardId, true);
      else setHash(null, true);
    }
    if (reopenCard && cardId && cardById.has(cardId)) {
      openDetail(cardById.get(cardId), null, null, { history: false });
    }
  }

  function onPopState() {
    const route = parseRoute();
    if (route?.type === "film") {
      closeDocument({ history: false, reopenCard: false });
      closeDetail({ history: false });
      const card = cardById.get(route.id);
      if (card?.video?.youtube) {
        openFilm(card, route.time, { history: false });
      }
      return;
    }
    if (route?.type === "doc") {
      closeFilm({ history: false, reopenCard: false });
      closeDocument({ history: false, reopenCard: false });
      openDocument(route.id, route.anchor, null, { history: false });
      return;
    }
    if (route?.type === "card") {
      closeFilm({ history: false, reopenCard: false });
      closeDocument({ history: false, reopenCard: false });
      const card = cardById.get(route.id);
      if (card) openDetail(card, null, null, { history: false });
      return;
    }
    closeFilm({ history: false, reopenCard: false });
    closeDocument({ history: false, reopenCard: false });
    closeDetail({ history: false });
  }

  function suspend() {
    stopTour();
    if (filmFrame) {
      filmFrame.src = "about:blank";
      filmFrame.remove();
      filmFrame = null;
    }
  }

  function libraryBack() {
    if (filmView && !filmView.hidden) {
      closeFilm();
      return true;
    }
    if (docView && !docView.hidden) {
      closeDocument();
      return true;
    }
    if (dialog?.open) {
      closeDetail();
      return true;
    }
    return false;
  }

  applyFilters();

  if (signal) {
    window.addEventListener("popstate", onPopState, { signal });
  }

  const initialRoute = parseRoute();
  if (initialRoute?.type === "doc" && docsById.has(initialRoute.id)) {
    requestAnimationFrame(() => {
      if (library.isConnected) {
        openDocument(initialRoute.id, initialRoute.anchor, null, {
          history: false,
        });
      }
    });
  } else if (initialRoute?.type === "film") {
    const initialCard = cardById.get(initialRoute.id);
    if (initialCard?.video?.youtube) {
      requestAnimationFrame(() => {
        if (library.isConnected) {
          openFilm(initialCard, initialRoute.time, { history: false });
        }
      });
    }
  } else if (initialRoute?.type === "card") {
    const initialCard = cardById.get(initialRoute.id);
    if (initialCard) {
      requestAnimationFrame(() => {
        if (library.isConnected) {
          openDetail(initialCard, null, null, { history: false });
        }
      });
    }
  }

  return { element: library, back: libraryBack, suspend };
}

/**
 * Mount the Theseus Library into the shell-provided root element.
 * Calling again replaces the previous contents cleanly.
 *
 * @param {HTMLElement} root
 * @param {{ onClose?: () => void }} [options]
 */
export async function mountLibrary(root, { onClose } = {}) {
  if (!root || root.nodeType !== Node.ELEMENT_NODE) {
    throw new TypeError("mountLibrary(root, options): root must be an element");
  }

  const previous = mountTokens.get(root);
  previous?.controller?.abort();
  const controller = new AbortController();
  const token = { controller };
  mountTokens.set(root, token);
  root.classList.add("library-host");
  root.replaceChildren(
    buildStateView({
      title: "Opening the archive",
      message: "Fetching the catalogue, plates, and provenance.",
      onClose,
      loading: true,
    })
  );

  try {
    const [response, docsResponse] = await Promise.all([
      fetch(LIBRARY_DATA_URL, { cache: "no-cache" }),
      fetch(DOCUMENTS_DATA_URL, { cache: "no-cache" }),
    ]);
    if (!response.ok) {
      throw new Error(`The library catalogue could not be loaded (HTTP ${response.status}).`);
    }
    const data = await response.json();
    let documents = [];
    if (docsResponse.ok) {
      const payload = await docsResponse.json();
      if (payload && Array.isArray(payload.documents)) documents = payload.documents;
    }
    if (mountTokens.get(root) !== token) return;
    if (!data || !Array.isArray(data.sections) || !Array.isArray(data.cards)) {
      throw new Error("The library catalogue is malformed.");
    }
    const built = buildLibrary(data, onClose, {
      signal: controller.signal,
      documents,
    });
    root.replaceChildren(built.element);
    requestAnimationFrame(() => {
      if (root.isConnected && mountTokens.get(root) === token) {
        root.querySelector(".lib-title")?.focus({ preventScroll: true });
      }
    });
    return { back: built.back, suspend: built.suspend };
  } catch (error) {
    if (mountTokens.get(root) !== token) return;
    console.error("[Theseus library]", error);
    root.replaceChildren(
      buildStateView({
        title: "The catalogue is unavailable",
        message: `${error.message} The archive can be retried, or you can return to the title screen.`,
        onClose,
        onRetry: () => mountLibrary(root, { onClose }),
      })
    );
    return { back: () => false, suspend: () => {} };
  }
}
