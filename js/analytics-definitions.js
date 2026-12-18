export const meoIcon = '<path d="m5 9-1-6 6 4h4l6-4-1 6a8 8 0 1 1-14 0Z"/><path d="m11 13.25 1 1 1-1Zm1 1v1m-1.5.5 1.5-.5 1.5.5"/>';
export const sections = { about: "About", projects: "Projects", experience: "Experience", skills: "Skills", contact: "Contact", analytics: "Analytics", error: "Unavailable page" };
export const projects = { "your-next-project": "Your Next Project", tas360: "Tas360", "tas360-atlas": "Tas360 Atlas", bentar8: "Bentar8", bentar8processor: "Bentar8Processor", balibase: "BaliBase", "urban-cms": "Urban CMS", compass: "Compass", "hamilton-centre": "Hamilton Centre", "bridge-partners": "Bridge Partners", "previous-portfolio": "Previous Portfolio", enlang: "Enlang" };
export const achievements = {
  found_404: ["Oops Engineer", "Find the 404 page."],
  light_mode: ["The Bright Knight", "Switch to light mode."],
  custom_theme: ["Designer of the Year", "Save custom colours."],
  meo_finale: ["Final Meow", "Reach Meo's final message."]
};
export const eventRules = [
  ["session_start", "Session started", "Starts after 30 minutes without activity; reloads and tabs share a session.", "analytics.js"],
  ["section_view", "Section opened", "Initial portfolio section or a change of section; Analytics is excluded. Re-selecting the same tab does not count.", "navigation.js"],
  ["engagement_update", "Active time saved", "Cumulative active time per document and section; pauses when hidden, unfocused or idle for 60 seconds. The server bounds credited time by observed session duration.", "analytics.js"],
  ["project_view", "Project card seen", "At least 75% of the card heading visible for 2 active seconds. Once per document.", "analytics.js"],
  ["project_link_click", "Project link opened", "Website, case study, overview, prototype or wireframes. Urban CMS is marked unavailable.", "index.html"],
  ["experience_toggle", "Experience toggled", "A visitor expands or collapses a role. Automatic layout changes do not count.", "experience.js"],
  ["contact_click", "Contact selected", "Email, LinkedIn or WhatsApp, with contact/sidebar/profile placement. Does not confirm a message was sent.", "index.html"],
  ["recognition_click", "Recognition opened", "The Orpetron award link was selected.", "index.html"],
  ["meo_interaction", "Meo interaction", "Click, Enter or Space on either cat. Mirrored storage updates never count.", "cat.js"],
  ["meo_coding_update", "Meo coding time", "Cumulative coding time per document. Requires an on-screen cat and a focused, visible tab. Finale pauses time; retries add nothing. Credited time is bounded by server-observed session duration.", "analytics.js"],
  ["meo_finale_started", "Meo finale started", "The action after the tenth phrase starts the finale.", "cat.js"],
  ["meo_finale_reached", "Meo’s final message", "Meo’s final message is visible in a focused tab. Unlocks Final Meow; starting the animation alone does not.", "cat.js"],
  ["theme_changed", "Theme switched", "Base theme selected in the header or editor; editor changes can be previews.", "theme.js / theme-settings.js"],
  ["theme_editor_opened", "Theme editor opened", "The theme dialog opens.", "theme-settings.js"],
  ["theme_editor_closed", "Theme editor closed", "The dialog closes, with saved/cancelled and changed flags.", "theme-settings.js"],
  ["theme_saved", "Custom theme saved", "Real colour changes saved successfully. Only the number of changed tokens is sent.", "theme-settings.js"],
  ["sidebar_changed", "Sidebar changed", "A completed resize, collapse or expand. No pointer coordinates or automatic restoration.", "sidebar-layout.js"],
  ["page_error", "Unavailable page viewed", "404 or Urban CMS unavailable page shown, with known entry context. HTTP status codes are not inspected.", "error-analytics.js"],
  ["error_return", "Returned to portfolio", "Return from a recorded unavailable page, including browser-back restoration.", "analytics.js"],
  ["achievement_completed", "Achievement completed", "Calculated by the server from stored events. Once per type per session.", "app/analytics.php"]
];
export const eventLabels = Object.fromEntries(eventRules.map(([name, label]) => [name, label]));
export const label = (value) => sections[value] ?? projects[value] ?? achievements[value]?.[0]
  ?? ({ urban_unavailable: "Urban CMS unavailable", "404": "Page not found",
    desktop: "Computer", mobile: "Mobile", tablet: "Tablet", unknown: "Unknown",
    chrome: "Chrome", safari: "Safari", firefox: "Firefox", edge: "Edge", other: "Other",
    website: "Website", case_study: "Case study", overview: "Project overview",
    prototype: "Prototype", wireframes: "Wireframes", email: "Email", linkedin: "LinkedIn",
    whatsapp: "WhatsApp", sidebar: "Sidebar", profile: "Profile menu", unavailable: "Unavailable",
    "experience-1": "Product Designer & UX Consultant", "experience-2": "Founder · Tas360",
    "experience-3": "Interaction Engineer", "experience-4": "Co-Founder · Enlang",
    "experience-5": "Senior UI/UX Designer", "experience-6": "Web Designer & Developer"
  })[value] ?? String(value).replaceAll("_", " ");
