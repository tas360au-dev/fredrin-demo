import { updatePageMetadata } from "./seo.js";

export function isPlainClick(event) {
  return event.button === 0 &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function initNavigation() {
  const links = [...document.querySelectorAll(".nav-links a")].filter(
    (link) => document.getElementById(link.getAttribute("aria-controls"))
  );
  const panels = links.map((link) =>
    document.getElementById(link.getAttribute("aria-controls"))
  );
  const listeners = new Set();
  const base = new URL("../", import.meta.url);
  const pages = JSON.parse(document.getElementById("portfolio-pages")?.textContent || "{}");
  const pathFor = (id) => pages[id]?.path ?? base.pathname + (id === "about" ? "" : id + "/");

  function sectionFromLocation() {
    // Fragments never reach the server. Upgrade shared links in place,
    // preserving query parameters without adding a Back-button entry.
    const legacySection = window.location.hash.slice(1);
    if (panels.some((panel) => panel.id === legacySection)) {
      window.history.replaceState(window.history.state, "", pathFor(legacySection) + window.location.search);
      return legacySection;
    }
    return panels.find((panel) => pathFor(panel.id) === window.location.pathname)?.id ?? "about";
  }

  function showSection() {
    const sectionId = sectionFromLocation();
    const activePanel = panels.find((panel) => panel.id === sectionId) ?? panels[0];
    if (!activePanel) return;
    panels.forEach((panel) => { panel.hidden = panel !== activePanel; });
    links.forEach((link) => {
      const isActive = link.getAttribute("aria-controls") === activePanel.id;
      link.classList.toggle("active", isActive);
      if (isActive) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const activeLink = links.find(
      (link) => link.getAttribute("aria-controls") === activePanel.id
    );
    document.title = pages[activePanel.id]?.title ??
      "Vlad Vovk - Design, Code & AI · " + activeLink.textContent.trim();
    updatePageMetadata(pages[activePanel.id]);
    const mobileSection = document.querySelector(".mobile-section-toggle");
    if (mobileSection) {
      mobileSection.replaceChildren(
        activeLink.querySelector("svg").cloneNode(true),
        activeLink.querySelector("span").cloneNode(true)
      );
    }
    listeners.forEach((listener) => listener(activePanel.id));
    document.dispatchEvent(new CustomEvent("vladlin:section-change"));
  }

  function navigate(sectionId) {
    if (!panels.some((panel) => panel.id === sectionId)) return;
    const path = pathFor(sectionId) + window.location.search;
    if (window.location.pathname + window.location.search + window.location.hash !== path) {
      window.history.pushState(null, "", path);
    }
    showSection();
  }

  // Native hrefs support new tabs and no-JS navigation. Delegation also
  // covers achievement links created after initialization.
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || !isPlainClick(event)) return;
    const link = event.target.closest("a[href]");
    if (!link || link.hasAttribute("download") ||
        (link.target && link.target !== "_self")) return;
    const url = new URL(link.href);
    if (url.origin !== window.location.origin || (url.search && url.search !== window.location.search)) return;
    const section = panels.find((panel) => pathFor(panel.id) === url.pathname);
    if (!section || url.hash) return;
    event.preventDefault();
    navigate(section.id);
  });

  document.addEventListener("keydown", (event) => {
    if (!event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
    const digit = event.code.match(/^(?:Digit|Numpad)([1-6])$/)?.[1] ?? event.key;
    if (!/^[1-6]$/.test(digit)) return;
    const link = links[Number(digit) - 1];
    if (!link) return;
    event.preventDefault();
    if (event.repeat || document.querySelector("dialog[open]")) return;
    navigate(link.getAttribute("aria-controls"));
    link.focus({ preventScroll: true });
  }, true);

  window.addEventListener("popstate", showSection);
  window.addEventListener("hashchange", showSection);
  showSection();

  return {
    links,
    navigate,
    current: () => panels.find((panel) => !panel.hidden)?.id ?? "about",
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
