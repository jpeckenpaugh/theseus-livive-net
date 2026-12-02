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

function buildLibrary(data, onClose) {
  const sections = data.sections;
  const cards = data.cards;
  const sectionTitleById = new Map(sections.map((section) => [section.id, section.title]));
  const knownSections = new Set(sectionTitleById.keys());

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
        if (show) inSection += 1;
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

  let dialog = null;

  function openDetail(card, trigger, sectionTitle) {
    if (dialog) {
      dialog.close();
      dialog.remove();
      dialog = null;
    }

    const modal = document.createElement("dialog");
    modal.className = card.image
      ? "lib-dialog"
      : "lib-dialog lib-dialog--no-media";
    modal.setAttribute("aria-labelledby", "lib-detail-title");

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
    const close = el("button", "lib-dialog-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close this card");
    close.addEventListener("click", () => modal.close());
    copy.append(close);

    const meta = el("div", "lib-detail-meta");
    meta.append(kindBadge(card.kind));
    meta.append(
      el("span", "lib-detail-section", sectionTitle || sectionTitleById.get(card.section) || "Archive")
    );
    copy.append(meta);

    const title = el("h2", "lib-detail-title", card.title);
    title.id = "lib-detail-title";
    copy.append(title);

    if (card.quote) {
      const quote = el("blockquote", "lib-detail-quote", `“${card.quote}”`);
      copy.append(quote);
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
      audio.setAttribute("aria-label", "Synthetic voice reading of Shannon's 1951 talk");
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

    article.append(copy);
    modal.append(article);

    modal.addEventListener("click", (event) => {
      if (event.target === modal) modal.close();
    });
    // The shell also listens for Escape on document. Keep modal keys local so
    // closing a card does not also navigate back to the title screen.
    modal.addEventListener("keydown", (event) => {
      event.stopPropagation();
    });
    modal.addEventListener("close", () => {
      modal.remove();
      if (dialog === modal) dialog = null;
      if (trigger?.isConnected) trigger.focus();
    });

    library.append(modal);
    dialog = modal;
    modal.showModal();
  }

  applyFilters();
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

  const token = {};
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
    root.replaceChildren(buildLibrary(data, onClose));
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
