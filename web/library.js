// The Theseus Library — a browsable, simulation-linked archive.
// No framework, no build step. All card text is inserted with textContent.

const LIBRARY_DATA_URL = new URL("./data/library.json", import.meta.url);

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
  if (card.audio) {
    tags.append(el("span", "lib-card-tag lib-card-tag--audio", "audio"));
  }
  foot.append(tags);
  foot.append(el("span", "lib-card-open", "Open →"));
  button.append(foot);

  button.addEventListener("click", () => onOpen(card, button, sectionTitle));
  return button;
}

function buildLibrary(data, onClose, { signal } = {}) {
  const sections = data.sections;
  const cards = data.cards;
  const sectionTitleById = new Map(sections.map((section) => [section.id, section.title]));
  const knownSections = new Set(sectionTitleById.keys());
  const cardById = new Map(cards.map((card) => [card.id, card]));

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

  function hashCardId() {
    const match = window.location.hash.match(/^#library\/(.+)$/);
    if (!match) return null;
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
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

  function createDialog() {
    const modal = document.createElement("dialog");
    modal.className = "lib-dialog lib-reader-dialog";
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
      const focusTarget =
        lastTrigger?.isConnected ? lastTrigger : library.querySelector(".lib-title");
      focusTarget?.focus?.({ preventScroll: true });
    });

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

    if (card.quote) {
      copy.append(el("blockquote", "lib-detail-quote", `“${card.quote}”`));
    }

    if (card.body) {
      copy.append(el("p", "lib-detail-text", card.body));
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
  }

  function goToIndex(index) {
    if (!reader) return;
    if (index < 0 || index >= reader.ids.length) return;
    if (index === reader.index) return;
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
    const ids = state.visibleCards.map((item) => item.id);
    let index = ids.indexOf(card.id);
    if (index < 0) {
      ids.unshift(card.id);
      index = 0;
    }
    reader = { ids, index };
    lastTrigger = trigger || null;
    if (!dialog) createDialog();
    renderReader();
    if (!dialog.open) {
      dialog.showModal();
      setHash(card.id, options.history === false);
    } else {
      setHash(card.id, true);
    }
  }

  function closeDetail({ history: updateHistory = true } = {}) {
    if (!dialog) return;
    if (updateHistory) setHash(null, true);
    if (dialog.open) dialog.close();
    reader = null;
  }

  function onPopState() {
    if (!dialog?.open) return;
    const id = hashCardId();
    if (!id || !cardById.has(id)) {
      closeDetail({ history: false });
      return;
    }
    goTo(id);
  }

  applyFilters();

  if (signal) {
    window.addEventListener("popstate", onPopState, { signal });
  }

  const initialCardId = hashCardId();
  const initialCard = initialCardId ? cardById.get(initialCardId) : null;
  if (initialCard) {
    requestAnimationFrame(() => {
      if (library.isConnected) {
        openDetail(initialCard, null, null, { history: false });
      }
    });
  }

  return library;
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
    const response = await fetch(LIBRARY_DATA_URL, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`The library catalogue could not be loaded (HTTP ${response.status}).`);
    }
    const data = await response.json();
    if (mountTokens.get(root) !== token) return;
    if (!data || !Array.isArray(data.sections) || !Array.isArray(data.cards)) {
      throw new Error("The library catalogue is malformed.");
    }
    root.replaceChildren(buildLibrary(data, onClose, { signal: controller.signal }));
    requestAnimationFrame(() => {
      if (root.isConnected && mountTokens.get(root) === token) {
        root.querySelector(".lib-title")?.focus({ preventScroll: true });
      }
    });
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
  }
}
