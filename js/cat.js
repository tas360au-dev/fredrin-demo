const STORAGE = "vladlin-meo-state-v1";
const phrases = [
  "Bloody good startup!", "Purr request approved", "Meow or never!",
  "Hire my human", "No bugs. Just features", "Powered by coffee",
  "I live in Meowai", "Ctrl + Meow", "Trust the paws", "Ship it!"
];
const speechDuration = 3500;
let controllers = [];
let record = { mode: "idle", index: 0, speechUntil: 0 };
let initialised = false;
let presenceSignature = "";
let finalMessageAt = null;

function stored() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE));
    if (value && ["idle", "finale", "returning"].includes(value.mode)
        && Number.isInteger(value.index) && value.index >= 0 && value.index <= 10
        && Number.isFinite(value.speechUntil)
        && (value.mode === "idle" || Number.isFinite(value.at) && Number.isFinite(value.turn))) return value;
  } catch { /* Keep the cat interactive without storage. */ }
  return record;
}

function frame(value, now = Date.now()) {
  if (value.mode === "idle") return { phase: "idle", index: value.index,
    text: now < value.speechUntil && value.index > 0 ? phrases[value.index - 1] : "",
    head: 0, glasses: 0 };
  const elapsed = Math.max(0, now - value.at);
  if (value.mode === "finale") {
    if (elapsed < value.turn) return { phase: "turning", index: 10, text: "",
      head: Math.min(480, elapsed), glasses: Math.min(920, elapsed) };
    if (elapsed < value.turn + speechDuration) return { phase: "question", index: 10,
      text: "So... are we hired?", head: 480, glasses: 920 };
    const reverse = elapsed - value.turn - speechDuration;
    if (reverse < 960) return { phase: "returning", index: 10, text: "",
      glasses: Math.max(440, 920 - reverse), head: Math.max(0, 480 - Math.max(0, reverse - 480)) };
  } else {
    const glasses = Number.isFinite(value.glasses) ? value.glasses : 480;
    const head = Number.isFinite(value.head) ? value.head : 480;
    if (elapsed < glasses + head) return { phase: "returning", index: value.index, text: "",
      glasses: 440 + Math.max(0, glasses - elapsed), head: Math.max(0, head - Math.max(0, elapsed - glasses)) };
  }
  return { phase: "idle", index: 0, text: "", head: 0, glasses: 0 };
}

export function getMeoPresence() {
  const visible = controllers.filter(({ cat, intersecting }) =>
    intersecting && cat.getClientRects().length && !cat.closest("[hidden]"));
  const phase = frame(record).phase;
  const reason = document.hidden ? "hidden" : !document.hasFocus() ? "unfocused"
    : !visible.length ? "offscreen" : phase !== "idle" ? "distracted" : "coding";
  return { coding: reason === "coding", visible: visible.length > 0, phase, reason };
}

function publishPresence() {
  const presence = getMeoPresence();
  const signature = [presence.coding, presence.visible, presence.phase, presence.reason].join(":");
  if (signature !== presenceSignature) {
    presenceSignature = signature;
    document.dispatchEvent(new CustomEvent("vladlin:meo-presence", { detail: presence }));
  }
}

function messageVisible(speech) {
  if (!speech.classList.contains("is-visible") || !speech.textContent) return false;
  const box = speech.getBoundingClientRect();
  const panel = speech.closest(".content-panel")?.getBoundingClientRect();
  const left = Math.max(0, panel?.left ?? 0, box.left);
  const top = Math.max(0, panel?.top ?? 0, box.top);
  const right = Math.min(innerWidth, panel?.right ?? innerWidth, box.right);
  const bottom = Math.min(innerHeight, panel?.bottom ?? innerHeight, box.bottom);
  return box.width > 0 && box.height > 0
    && Math.max(0, right - left) * Math.max(0, bottom - top) >= box.width * box.height * .9;
}

// Attach the bubble to the actual face geometry, not to a viewport breakpoint
// or to the width of its text. Hidden panels are never measured.
function positionSpeech({ cat, speech }) {
  if (!speech.textContent || !cat.getClientRects().length || cat.closest("[hidden]")) return;
  const svg = cat.querySelector(".animated-cat");
  const matrix = svg.getScreenCTM();
  if (!matrix) return;
  const face = svg.querySelector(".cat-speech-anchor");
  const anchor = new DOMPoint(face.cx.baseVal.value, face.cy.baseVal.value).matrixTransform(matrix);
  const box = cat.querySelector(".cat-stage").getBoundingClientRect();
  const boundary = cat.closest(".meo-analytics") ?? cat.closest(".content-panel");
  const bounds = boundary.getBoundingClientRect();
  const style = getComputedStyle(boundary);
  const min = Math.max(4, bounds.left + parseFloat(style.paddingLeft));
  const max = Math.min(innerWidth - 4, bounds.right - parseFloat(style.paddingRight));
  const width = speech.offsetWidth;
  const preferredLeft = anchor.x + 24 - width;
  const left = Math.max(min, Math.min(preferredLeft, max - width));
  let top = anchor.y - speech.offsetHeight - 12;
  if (left > preferredLeft + 1) {
    // If the left edge forces the bubble across the face, place it above
    // the actual head instead of covering it or moving the cat.
    const headTop = new DOMPoint(face.cx.baseVal.value, Number(face.dataset.headTop)).matrixTransform(matrix);
    top = Math.min(top, headTop.y - speech.offsetHeight - 4);
  }
  speech.style.left = (left - box.left) + "px";
  speech.style.top = (top - box.top) + "px";
  speech.style.setProperty("--speech-tail-left", (anchor.x - left - 3) + "px");
}

function render() {
  const current = frame(record);
  controllers.forEach((controller) => {
    const { cat, speech } = controller;
    cat.classList.toggle("is-finale", current.phase !== "idle");
    const changed = speech.textContent !== current.text
      || speech.classList.contains("is-visible") !== Boolean(current.text);
    if (changed) {
      speech.textContent = current.text;
      speech.classList.toggle("is-visible", Boolean(current.text));
      positionSpeech(controller);
    }
    if (current.phase !== "idle") {
      for (const [selector, time] of [[".cat-finale-head", current.head], [".cat-glasses", current.glasses]]) {
        const animation = cat.querySelector(selector)?.getAnimations()[0];
        if (animation) { animation.pause(); animation.currentTime = time; }
      }
    }
  });
  publishPresence();
  const presence = getMeoPresence();
  if (current.phase === "question" && presence.visible && !document.hidden && document.hasFocus()
      && controllers.some(({ speech, intersecting }) => intersecting && messageVisible(speech))
      && finalMessageAt !== record.at) {
    finalMessageAt = record.at;
    emit("meo_finale_reached", {});
  }
}

function mutate(callback) {
  const change = () => {
    record = stored();
    const current = frame(record);
    if (current.phase === "idle" && record.mode !== "idle") record = { mode: "idle", index: 0, speechUntil: 0 };
    const next = callback(record, current);
    if (next) {
      record = next;
      try { localStorage.setItem(STORAGE, JSON.stringify(record)); } catch { /* In-memory sync between both cats remains. */ }
    }
    render();
  };
  if (navigator.locks?.request) navigator.locks.request(STORAGE, change).catch(() => {});
  else change();
}

function emit(name, properties) {
  document.dispatchEvent(new CustomEvent("vladlin:track", { detail: { name, properties } }));
}

function pet(placement) {
  mutate((value, current) => {
    const stage = current.phase === "turning" || current.phase === "returning" ? "busy"
      : current.phase === "question" ? "return" : value.index === phrases.length ? "finale" : "phrase";
    emit("meo_interaction", { stage, phrase: stage === "phrase" ? value.index + 1 : value.index, placement });
    if (stage === "busy") return null;
    if (stage === "return") return { mode: "returning", index: value.index, speechUntil: 0,
      at: Date.now(), turn: value.turn, head: 480, glasses: 480 };
    if (stage === "finale") {
      emit("meo_finale_started", {});
      return { mode: "finale", index: 10, speechUntil: 0, at: Date.now(),
        turn: matchMedia("(prefers-reduced-motion: reduce)").matches ? 150 : 1100 };
    }
    return { mode: "idle", index: value.index + 1, speechUntil: Date.now() + speechDuration };
  });
}

function dismiss() {
  mutate((value, current) => {
    if (current.phase === "idle") return { ...value, speechUntil: 0 };
    if (current.phase === "returning") return null;
    return { mode: "returning", index: value.index, speechUntil: 0, at: Date.now(), turn: value.turn,
      head: current.head, glasses: Math.max(0, current.glasses - 440) };
  });
}

function cloneCat(original, target) {
  const clone = original.cloneNode(true);
  clone.classList.add("meo-cat-preview");
  clone.classList.remove("is-finale");
  clone.dataset.meoPlacement = "analytics";
  clone.setAttribute("aria-label", "Talk to Meo");
  const ids = new Map([...clone.querySelectorAll("[id]")].map((node) => [node.id, node.id + "-analytics"]));
  [clone, ...clone.querySelectorAll("*")].forEach((node) => {
    [...node.attributes].forEach(({ name, value }) => {
      if (name === "id" && ids.has(value)) node.setAttribute(name, ids.get(value));
      else {
        let next = value.replace(/url\(#([^)]+)\)/g, (all, id) => ids.has(id) ? "url(#" + ids.get(id) + ")" : all);
        if (next.startsWith("#") && ids.has(next.slice(1))) next = "#" + ids.get(next.slice(1));
        if (name === "aria-controls" && ids.has(next)) next = ids.get(next);
        if (next !== value) node.setAttribute(name, next);
      }
    });
  });
  target.replaceChildren(clone);

  return clone;
}

export function initCat() {
  if (initialised) return;
  const original = document.querySelector("#about .about-illustration");
  if (!original) return;
  initialised = true;
  original.dataset.meoPlacement = "about";
  const cats = [original];
  const target = document.querySelector("[data-meo-cat]");
  if (target) cats.push(cloneCat(original, target));
  controllers = cats.map((cat) => ({ cat, speech: cat.querySelector(".cat-speech"), intersecting: false }));
  record = stored();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const controller = controllers.find(({ cat }) => cat.contains(entry.target));
      if (controller) controller.intersecting = entry.isIntersecting && entry.intersectionRatio >= .25;
    });
    publishPresence();
  }, { threshold: [0, .25, .75, 1] });
  const sizing = new ResizeObserver(() => controllers.forEach(positionSpeech));
  controllers.forEach(({ cat }) => {
    observer.observe(cat.querySelector(".animated-cat"));
    sizing.observe(cat);
    cat.addEventListener("click", () => pet(cat.dataset.meoPlacement));
    cat.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) pet(cat.dataset.meoPlacement);
      }
      if (event.key === "Escape") dismiss();
    });
  });
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE || event.key === null) { record = stored(); render(); }
  });
  ["focus", "blur", "pageshow"].forEach((name) => window.addEventListener(name, render));
  document.addEventListener("visibilitychange", render);
  document.addEventListener("vladlin:section-change", () => {
    render();
    controllers.forEach(positionSpeech);
  });
  window.addEventListener("resize", () => controllers.forEach(positionSpeech));
  document.fonts?.ready.then(() => controllers.forEach(positionSpeech));
  setInterval(render, 100);
  render();
}
