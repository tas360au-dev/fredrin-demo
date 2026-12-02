// Keep metadata consistent with server-rendered pages during fast navigation.
export function updatePageMetadata(page) {
  if (!page) return;
  document.title = page.title;
  const set = (selector, value, attribute = "content") =>
    document.querySelector(selector)?.setAttribute(attribute, value);
  set('meta[name="robots"]', page.robots);
  set('meta[name="description"]', page.description);
  set('link[rel="canonical"]', page.canonical, "href");
  for (const [property, value] of Object.entries({
    "og:title": page.title, "og:description": page.description, "og:url": page.canonical,
    "og:image": page.image, "og:image:secure_url": page.image, "og:image:alt": page.imageAlt
  })) set('meta[property="' + property + '"]', value);
  for (const [name, value] of Object.entries({
    "twitter:title": page.title, "twitter:description": page.description,
    "twitter:image": page.image, "twitter:image:alt": page.imageAlt
  })) set('meta[name="' + name + '"]', value);
  const structuredData = document.getElementById("structured-data");
  if (structuredData) structuredData.textContent = JSON.stringify(page.schema);
}
