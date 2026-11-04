"""Check built marketing links and sitemap: python3 scripts/check-marketing.py."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1] / 'marketing' / 'dist'
SITE = 'https://slackpipes.com'


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links, self.ids, self.robots = [], set(), []
        self.email_off = False
        self.unprotected_emails = []
        self.feed(html)

    def handle_comment(self, text):
        if text.strip() == 'email_off':
            self.email_off = True
        elif text.strip() == '/email_off':
            self.email_off = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.add(attrs['id'])
        if tag == 'meta' and attrs.get('name', '').lower() == 'robots':
            self.robots.append(attrs.get('content', '').lower())
        if tag == 'a' and 'href' in attrs:
            self.links.append(attrs['href'])
            if attrs['href'].startswith('mailto:') and not self.email_off:
                self.unprotected_emails.append(attrs['href'])


pages = {}
for file in ROOT.rglob('index.html'):
    route = '/' + file.parent.relative_to(ROOT).as_posix().strip('.')
    route = route.rstrip('/') + '/'
    pages[route] = Page(file.read_text())
assert pages, 'Build the marketing site first'
errors = []
for route, page in pages.items():
    for email in page.unprotected_emails:
        errors.append(f'{route}: Cloudflare can rewrite {email} to a broken HTTP link')
    for href in page.links:
        url = urlsplit(urljoin(SITE + route, href))
        if url.netloc != 'slackpipes.com' or url.scheme not in ('http', 'https'):
            continue
        path = unquote(url.path) or '/'
        target = pages.get(path)
        if target is None:
            if path + '/' in pages:
                errors.append(f'{route}: {href} redirects; use {path}/')
            elif not (ROOT / path.lstrip('/')).is_file():
                errors.append(f'{route}: missing target {href}')
        elif url.fragment and unquote(url.fragment) not in target.ids:
            errors.append(f'{route}: missing anchor {href}')

sitemap = ET.parse(ROOT / 'sitemap-0.xml')
urls = [node.text for node in sitemap.iter() if node.tag.endswith('}loc')]
for url in urls:
    page = pages.get(urlsplit(url).path)
    if page is None:
        errors.append(f'Sitemap target missing: {url}')
    elif any({'noindex', 'none'} & {token.strip() for token in value.split(',')} for value in page.robots):
        errors.append(f'Noindex page in sitemap: {url}')
assert not errors, '\n' + '\n'.join(errors)
print(f'Checked {len(pages)} pages and {len(urls)} sitemap URLs: links, anchors, email opt-out, and indexing passed')
