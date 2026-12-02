import { achievements } from "./analytics-definitions.js";

export function initNotifications() {
  const panel = document.getElementById("notifications-panel");
  const bell = document.querySelector(".notification-button");
  const markAll = panel?.querySelector("[data-mark-all-read]");
  const list = panel?.querySelector(".notifications-list");
  if (!panel || !bell || !markAll || !list) return;
  const storageKey = "fredrin-read-notifications";
  let readIds = load();
  const items = () => [...list.querySelectorAll("[data-notification-id]")];

  function load(fallback = new Set()) {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || "[]");
      return new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : []);
    } catch { return fallback; }
  }

  function render() {
    let unread = 0;
    items().forEach((item) => {
      const isRead = readIds.has(item.dataset.notificationId);
      item.classList.toggle("is-read", isRead);
      const button = item.querySelector("[data-mark-read]");
      if (button) {
        button.disabled = isRead;
        button.setAttribute("aria-label", "Mark as read: " + item.querySelector("h3").textContent);
      }
      if (!isRead) unread++;
    });
    bell.classList.toggle("has-unread", unread > 0);
    bell.setAttribute("aria-label", unread ? "Notifications: " + unread + " unread notification" + (unread === 1 ? "" : "s") : "Notifications: all read");
    markAll.disabled = unread === 0;
  }

  function markRead(ids) {
    load().forEach((id) => readIds.add(id));
    ids.forEach((id) => readIds.add(id));
    render();
    try { localStorage.setItem(storageKey, JSON.stringify([...readIds].slice(-500))); } catch { /* Session-only read state. */ }
  }

  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mark-read]");
    if (button) markRead([button.closest("[data-notification-id]").dataset.notificationId]);
    if (event.target.closest("[data-achievement-link]")) bell.click();
  });
  markAll.addEventListener("click", () => markRead(items().map((item) => item.dataset.notificationId)));
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey || event.key === null) { readIds = load(readIds); render(); }
  });
  document.addEventListener("vladlin:achievements", (event) => {
    const { session, achievements: names } = event.detail;
    list.querySelectorAll("[data-session-achievement]").forEach((item) => {
      const name = item.dataset.notificationId.split(":").pop();
      if (item.dataset.sessionAchievement !== session || !Object.hasOwn(achievements, name)) item.remove();
    });
    names.forEach((name) => {
      if (!achievements[name]) return;
      const id = session + ":" + name;
      if (items().some((item) => item.dataset.notificationId === id)) return;
      const item = document.createElement("li");
      item.className = "notification-item";
      item.dataset.notificationId = id;
      item.dataset.sessionAchievement = session;
      const header = document.createElement("div");
      header.className = "notification-item-header";
      const title = document.createElement("h3");
      title.textContent = achievements[name][0];
      const read = document.createElement("button");
      read.type = "button";
      read.className = "notification-read-action";
      read.dataset.markRead = "";
      read.textContent = "Mark as read";
      header.append(title, read);
      const description = document.createElement("p");
      description.textContent = achievements[name][1];
      const link = document.createElement("a");
      link.href = "/fredrin/analytics/";
      link.dataset.achievementLink = "";
      link.textContent = "See your session in Analytics";
      item.append(header, description, link);
      list.prepend(item);
    });
    render();
  });
  render();
}
