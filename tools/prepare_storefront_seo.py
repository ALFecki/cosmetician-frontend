"""Prepare prerender metadata and the nginx SSI shell for a release."""

import argparse
import re
from html import escape
from html.parser import HTMLParser
from pathlib import Path


ORIGIN = 'https://skviderm.by'
SITE_TITLE = 'SkViDerm — профессиональная косметика и уход за кожей'
SITE_IMAGE = f'{ORIGIN}/assets/images/logo-og.png'
NOINDEX = '<meta name="robots" content="noindex, follow">'
PUBLIC_PAGES = {
    '': (
        SITE_TITLE,
        'Интернет-магазин SkViDerm. Профессиональная косметика и средства для ежедневного ухода за кожей.',
    ),
    'about': ('О SkViDerm — история и ценности', 'Узнайте об истории SkViDerm и нашем подходе к уходу за кожей.'),
    'products': (
        'Каталог профессиональной косметики — SkViDerm',
        'Выберите профессиональную косметику для очищения, увлажнения и ухода за кожей в каталоге SkViDerm.',
    ),
    'bundles': (
        'Наборы косметики — SkViDerm',
        'Наборы профессиональной косметики для ухода за кожей. Смотрите состав и сравнивайте стоимость с покупкой по отдельности.',
    ),
    'articles': ('Статьи об уходе за кожей — SkViDerm', 'Статьи SkViDerm о косметике, её компонентах и уходе за кожей.'),
    'delivery': ('Доставка и оплата — SkViDerm', 'Условия доставки и способы оплаты заказов в интернет-магазине SkViDerm.'),
    'contacts': ('Контакты — SkViDerm', 'Как связаться с магазином SkViDerm по вопросам косметики, заказов и доставки.'),
    'policy': (
        'Политика конфиденциальности — SkViDerm',
        'Как интернет-магазин SkViDerm обрабатывает и защищает персональные данные покупателей.',
    ),
}
SSI_PATH = '/_skviderm_seo?path=$storefront_seo_path'
SSI_HEAD = (
    '<!--# block name="storefront_seo_fallback" -->\n'
    f'<title>{SITE_TITLE}</title>\n{NOINDEX}\n'
    '<!--# endblock -->\n'
    f'<!--# include virtual="{SSI_PATH}&part=head" stub="storefront_seo_fallback" -->'
)
SSI_BODY = f'<!--# include virtual="{SSI_PATH}&part=body" -->'


class HTMLDocument(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.source = source
        self.line_starts = [0, *(match.end() for match in re.finditer('\n', source))]
        self.in_head = False
        self.title_start = None
        self.head_end = None
        self.app_root_end = None
        self.removals = []
        self.feed(source)
        self.close()

    def position(self):
        line, column = self.getpos()
        return self.line_starts[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag == 'head':
            self.in_head = True
        if not self.in_head:
            return
        start = self.position()
        if tag == 'title':
            self.title_start = start
        attrs = {key: (value or '').lower() for key, value in attrs}
        is_seo_meta = tag == 'meta' and any(
            value in ('description', 'robots') or value.startswith(('og:', 'twitter:'))
            for value in (attrs.get('name', ''), attrs.get('property', ''))
        )
        is_canonical = tag == 'link' and 'canonical' in attrs.get('rel', '').split()
        if is_seo_meta or is_canonical:
            self.removals.append((start, start + len(self.get_starttag_text()), ''))

    def handle_endtag(self, tag):
        start = self.position()
        if tag == 'title' and self.in_head and self.title_start is not None:
            self.removals.append((self.title_start, self.source.index('>', start) + 1, ''))
            self.title_start = None
        elif tag == 'head':
            self.head_end = start
            self.in_head = False
        elif tag == 'app-root':
            self.app_root_end = start

    def with_metadata(self, head, body=None):
        if self.head_end is None or (body is not None and self.app_root_end is None):
            raise ValueError('Angular output is missing </head> or </app-root>')
        edits = [*self.removals, (self.head_end, self.head_end, f'\n{head}\n')]
        if body is not None:
            edits.append((self.app_root_end, self.app_root_end, body))
        result = self.source
        for start, end, replacement in sorted(edits, reverse=True):
            result = result[:start] + replacement + result[end:]
        return result


def public_head(route, title, description):
    url = f'{ORIGIN}/{route}'
    title = escape(title)
    description = escape(description)
    return '\n'.join((
        f'<title>{title}</title>',
        f'<meta name="description" content="{description}">',
        '<meta name="robots" content="index, follow">',
        f'<link rel="canonical" href="{url}">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="SkViDerm">',
        '<meta property="og:locale" content="ru_BY">',
        f'<meta property="og:title" content="{title}">',
        f'<meta property="og:description" content="{description}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{SITE_IMAGE}">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{title}">',
        f'<meta name="twitter:description" content="{description}">',
        f'<meta name="twitter:image" content="{SITE_IMAGE}">',
    ))


def prepare(browser):
    csr_page = browser / 'index.csr.html'
    csr = HTMLDocument(csr_page.read_text(encoding='utf-8'))
    (browser / 'storefront-public.html').write_text(csr.with_metadata(SSI_HEAD, SSI_BODY), encoding='utf-8')
    fallback = f'<title>{SITE_TITLE}</title>\n{NOINDEX}'
    csr_page.write_text(csr.with_metadata(fallback), encoding='utf-8')

    pages = {browser / route / 'index.html': public_head(route, *metadata) for route, metadata in PUBLIC_PAGES.items()}
    for path in browser.glob('*/index.html'):
        pages.setdefault(path, fallback)
    for path, head in pages.items():
        document = HTMLDocument(path.read_text(encoding='utf-8'))
        path.write_text(document.with_metadata(head), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('browser', type=Path, help='Angular production browser output directory')
    prepare(parser.parse_args().browser)
