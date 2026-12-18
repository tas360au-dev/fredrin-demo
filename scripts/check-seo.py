#!/usr/bin/env python3
"""Verify real Apache/PHP routing and SEO without reading or writing analytics."""
from contextlib import contextmanager
from html.parser import HTMLParser
from pathlib import Path
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request
import urllib.error
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
SECTIONS = ["about", "projects", "experience", "skills", "contact", "analytics"]
PRODUCTION = "https://vladis.dev/fredrin/"


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.meta, self.links, self.panels, self.scripts, self.ids = {}, {}, {}, {}, []
        self.script = None
        self.feed(source)

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "meta":
            self.meta[attrs.get("name", attrs.get("property"))] = attrs.get("content")
        if tag == "link":
            self.links[attrs.get("rel")] = attrs.get("href")
        if tag == "section" and attrs.get("id") in SECTIONS:
            self.panels[attrs["id"]] = "hidden" not in attrs
        if tag == "script" and attrs.get("id") in {"structured-data", "portfolio-pages"}:
            self.script = attrs["id"]
            self.scripts[self.script] = ""

    def handle_data(self, data):
        if self.script:
            self.scripts[self.script] += data

    def handle_endtag(self, tag):
        if tag == "script":
            self.script = None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, fp, code, message, headers, newurl):
        return None


def request(base, path, method="GET", headers=None):
    req = urllib.request.Request(base + path, method=method, headers=headers or {})
    try:
        response = urllib.request.build_opener(NoRedirect).open(req, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.code, response.headers, response.read()


@contextmanager
def apache():
    binary = shutil.which("apache2")
    modules_dir = Path("/usr/lib/apache2/modules")
    php_modules = sorted(modules_dir.glob("libphp*.so"))
    if not binary or not php_modules:
        raise SystemExit("Apache with mod_php is required, or set SEO_BASE to an isolated test server.")
    dev = ROOT / ".dev"
    dev.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="seo-apache-", dir=dev) as temporary:
        tmp = Path(temporary)
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        config = tmp / "httpd.conf"
        modules = ["mpm_prefork", "authz_core", "authz_host", "alias", "dir", "mime", "rewrite", "autoindex", "headers"]
        config.write_text(f"""
ServerRoot "{tmp}"
DefaultRuntimeDir "{tmp}"
PidFile "{tmp}/httpd.pid"
Listen 127.0.0.1:{port}
ServerName localhost
User #{os.getuid()}
Group #{os.getgid()}
ErrorLog "{tmp}/error.log"
LogLevel warn
KeepAlive Off
""" + "\n".join(f'LoadModule {name}_module {modules_dir}/mod_{name}.so' for name in modules) + f"""
LoadModule php_module {php_modules[-1]}
TypesConfig /etc/mime.types
DocumentRoot "{tmp}"
Alias /fredrin/ "{ROOT}/"
<Directory "{ROOT}">
    Require all granted
    AllowOverride All
</Directory>
<FilesMatch "\\.php$">
    SetHandler application/x-httpd-php
</FilesMatch>
""")
        subprocess.run([binary, "-t", "-f", str(config)], check=True, capture_output=True)
        process = subprocess.Popen([binary, "-X", "-f", str(config)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(100):
                if process.poll() is not None:
                    raise AssertionError((tmp / "error.log").read_text())
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=.1):
                        break
                except OSError:
                    time.sleep(.05)
            else:
                raise AssertionError("Apache did not start")
            yield f"http://127.0.0.1:{port}/fredrin/"
        finally:
            process.terminate()
            process.wait(timeout=5)


def verify(base):
    titles, descriptions = set(), set()
    pages = {}
    for section in SECTIONS:
        suffix = "" if section == "about" else section + "/"
        status, headers, body = request(base, suffix, headers={"User-Agent": "SEO-check/1.0"})
        assert status == 200, (suffix, status)
        assert "text/html" in headers.get("Content-Type", "")
        source = body.decode()
        page = Page(source)
        pages[section] = page
        assert page.panels == {id: id == section for id in SECTIONS}, (section, page.panels)
        assert len(page.ids) == len(set(page.ids)), "Duplicate HTML ids"
        title = re.search(r"<title>(.*?)</title>", source).group(1)
        assert title not in titles
        titles.add(title)
        description = page.meta["description"]
        assert description and description not in descriptions
        descriptions.add(description)
        canonical = PRODUCTION + suffix
        assert page.links["canonical"] == canonical
        assert page.meta["og:url"] == canonical
        assert page.meta["og:description"] == description
        assert page.meta["twitter:description"] == description
        assert page.meta["twitter:card"] == "summary_large_image"
        assert page.meta["og:image"] == page.meta["twitter:image"]
        assert page.meta["og:image:width"] == "1200" and page.meta["og:image:height"] == "630"
        if section == "analytics":
            assert "noindex" in page.meta["robots"]
            assert "noindex" in headers.get("X-Robots-Tag", "")
        else:
            assert "noindex" not in page.meta["robots"]
            assert "noindex" not in headers.get("X-Robots-Tag", "")
            assert "max-image-preview:large" in page.meta["robots"]
        data = json.loads(page.scripts["structured-data"])
        assert data["@context"] == "https://schema.org"
        graph = data["@graph"]
        assert graph[0]["@type"] == "Person"
        assert graph[2]["url"] == canonical
        assert graph[2]["description"] == description
        assert json.loads(page.scripts["portfolio-pages"])[section]["canonical"] == canonical
        image_path = page.meta["og:image"].removeprefix(PRODUCTION)
        image_status, image_headers, png = request(base, image_path)
        assert image_status == 200 and image_headers.get_content_type() == "image/png"
        assert png[:8] == b"\x89PNG\r\n\x1a\n"
        assert struct.unpack(">II", png[16:24]) == (1200, 630)
        # Bots and humans receive the same HTML, not alternate crawler content.
        bot_status, _, bot_body = request(base, suffix, headers={"User-Agent": "OAI-SearchBot"})
        assert bot_status == status and bot_body == body
        assert 'href="/fredrin/projects/"' in source
        assert 'href="/fredrin/analytics/"' in source

    projects = json.loads(pages["projects"].scripts["structured-data"])["@graph"][3]
    assert projects["numberOfItems"] == 11
    for index, entry in enumerate(projects["itemListElement"], 1):
        assert entry["position"] == index
        assert entry["item"]["name"] and entry["item"]["description"]
        assert entry["item"]["@id"].split("#")[1] in pages["projects"].ids

    for old, destination in [
        ("index.html", ""), ("index.php", ""),
        ("%69ndex.html", ""), ("index%2ehtml", ""), ("/index.html", ""),
        ("%69ndex.php", ""), ("index%2ephp", ""), ("/index.php", ""),
        ("about", ""), ("about/", ""),
        *[(section, section + "/") for section in SECTIONS if section != "about"],
    ]:
        for query in ["", "?utm_source=shared&ref=legacy"]:
            status, headers, body = request(base, old + query)
            assert status == 301, (old, status)
            assert headers["Location"].endswith("/fredrin/" + destination + query), headers["Location"]
            assert b"<!-- portfolio:metadata -->" not in body

    for path, expected in [
        ("missing-route/", 404), ("projects/missing", 404), ("404.html", 404), ("403.html", 403),
        (".env", 403), (".git/config", 403), ("app/portfolio.php", 403), ("app/seo.php", 403),
        ("database/001_analytics.sql", 403), ("scripts/check-seo.py", 403),
        ("assets/", 403),
    ]:
        status, _, body = request(base, path)
        assert status == expected, (path, status, expected)
        assert b"noindex" in body, path

    for path in ["theme.js", "navigation.js", "js/navigation.js", "js/seo.js", "styles.css", "nojs.css", "assets/about-cat.webp"]:
        assert request(base, path)[0] == 200, path

    status, headers, body = request(base, "sitemap.xml")
    assert status == 200 and headers.get_content_type() == "application/xml"
    tree = ET.fromstring(body)
    urls = [element.text for element in tree.findall("{*}url/{*}loc")]
    assert urls == [PRODUCTION + ("" if id == "about" else id + "/") for id in SECTIONS if id != "analytics"]
    status, headers, body = request(base, "llms.txt")
    assert status == 200 and headers.get_content_type() == "text/plain"
    assert all(url.encode() in body for url in urls)
    print("PASS: Apache/PHP routes, 301 query preservation, SEO metadata, JSON-LD, PNGs, sitemap, bot parity, error statuses and private paths")
    # Reuse exactly this Apache process for browser checks, if requested.
    if os.environ.get("SEO_BROWSER") == "1":
        subprocess.run(["node", str(ROOT / "scripts/check-navigation.cjs")],
                       env=dict(os.environ, SEO_BASE=base), check=True)


if __name__ == "__main__":
    if os.environ.get("SEO_BASE"):
        verify(os.environ["SEO_BASE"])
    else:
        with apache() as base:
            verify(base)
