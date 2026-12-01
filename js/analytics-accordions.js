// Same height animation, timing and reduced-motion behavior as Experience.
export function initAnalyticsAccordions(root) {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const cards = new Map();

  function refresh() {
    for (const [card, controller] of cards) {
      if (!root.contains(card)) {
        controller.dispose();
        cards.delete(card);
      }
    }
    root.querySelectorAll("details").forEach((card) => {
      if (cards.has(card)) return;
      const summary = card.querySelector(":scope > summary");
      if (!summary) return;
      const content = document.createElement("div");
      content.className = "analytics-disclosure-content";
      const body = document.createElement("div");
      body.className = "analytics-disclosure-body";
      [...card.childNodes].filter((node) => node !== summary).forEach((node) => body.append(node));
      content.append(body);
      card.append(content);
      let targetOpen = card.open;
      let animation;
      let targetHeight;

      function sync() {
        summary.setAttribute("aria-expanded", String(targetOpen));
        content.inert = !targetOpen;
      }
      function finish() {
        const previous = animation;
        animation = null;
        targetHeight = null;
        card.open = targetOpen;
        sync();
        previous?.cancel();
      }
      function animateTo(open) {
        const from = card.open ? content.getBoundingClientRect().height : 0;
        animation?.cancel();
        animation = null;
        targetOpen = open;
        sync();
        card.open = true;
        targetHeight = open ? content.getBoundingClientRect().height : 0;
        if (reducedMotion.matches || !content.animate || !card.getClientRects().length ||
            Math.abs(from - targetHeight) < .5) {
          finish();
          return;
        }
        const current = content.animate(
          [{ height: from + "px" }, { height: targetHeight + "px" }],
          { duration: 220, easing: "ease", fill: "both" }
        );
        animation = current;
        current.onfinish = () => { if (animation === current) finish(); };
      }
      const click = (event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        event.preventDefault();
        animateTo(!targetOpen);
      };
      summary.addEventListener("click", click);
      card.addEventListener("toggle", () => {
        if (animation) return;
        targetOpen = card.open;
        sync();
      });
      const observer = new ResizeObserver(() => {
        if (animation && targetOpen && Math.abs(body.getBoundingClientRect().height - targetHeight) > 1)
          animateTo(true);
      });
      observer.observe(body);
      cards.set(card, {
        open: () => animateTo(true),
        finish: () => { if (animation) finish(); },
        dispose: () => {
          animation?.cancel();
          observer.disconnect();
          summary.removeEventListener("click", click);
        }
      });
      sync();
    });
  }
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) cards.forEach((card) => card.finish());
  });
  refresh();
  return {
    refresh,
    open(card) {
      if (card.tagName === "DETAILS") {
        refresh();
        cards.get(card)?.open();
      }
    }
  };
}
