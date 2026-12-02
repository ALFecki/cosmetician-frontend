import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name('prepare_storefront_seo.py')
SOURCE = '''<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><title>Общий заголовок</title><base href="/">
<meta content="Общее описание > новое" NAME="DESCRIPTION">
<meta name="robots" content="index, follow" />
<meta property="og:title" content="Общий заголовок">
<meta name="twitter:card" content="summary_large_image">
<link href="https://example.test/" rel="canonical" />
<link rel="stylesheet" href="styles-TEST.css"><script>var markup = '<meta name="robots">';</script>
</head><body><app-root ng-version="20.2.0"></app-root>
<script type="module" src="main-TEST.js"></script>
</body></html>'''
PUBLIC = ('', 'about', 'articles', 'products', 'bundles', 'delivery', 'contacts', 'policy')


class PrepareStorefrontSEOTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.browser = Path(directory.name)
        for route in (*PUBLIC, 'login', 'maintenance'):
            path = self.browser / route / 'index.html'
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(SOURCE, encoding='utf-8')
        (self.browser / 'index.csr.html').write_text(SOURCE, encoding='utf-8')

    def prepare(self):
        result = subprocess.run([sys.executable, '-B', str(SCRIPT), str(self.browser)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_public_prerenders_have_one_route_specific_canonical_and_metadata(self):
        self.prepare()
        titles = set()
        for route in PUBLIC:
            with self.subTest(route=route):
                page = (self.browser / route / 'index.html').read_text(encoding='utf-8')
                url = f'https://skviderm.by/{route}'
                self.assertEqual(page.count('rel="canonical"'), 1)
                self.assertIn(f'<link rel="canonical" href="{url}">', page)
                self.assertIn(f'<meta property="og:url" content="{url}">', page)
                self.assertIn('<meta name="description" content="', page)
                self.assertNotIn('NAME="DESCRIPTION"', page)
                self.assertNotIn('Общий заголовок', page)
                self.assertNotIn('noindex', page)
                self.assertIn('<script>var markup = \'<meta name="robots">\';</script>', page)
                titles.add(re.search(r'<title>(.*?)</title>', page).group(1))
        self.assertEqual(len(titles), len(PUBLIC))

    def test_shell_publishes_dynamic_head_and_body_with_noindex_fallback(self):
        self.prepare()
        shell = (self.browser / 'storefront-public.html').read_text(encoding='utf-8')
        head, body = shell.split('</head>')
        self.assertIn('/_skviderm_seo?path=$storefront_seo_path&part=head', head)
        self.assertIn('stub=', head)
        self.assertIn('content="noindex, follow"', head)
        self.assertNotIn('Общий заголовок', head)
        self.assertNotIn('property="og:', head)
        self.assertNotIn('rel="canonical"', head)
        self.assertIn('<base href="/">', head)
        self.assertIn('href="styles-TEST.css"', head)
        self.assertRegex(body, r'<app-root [^>]+><!--# include virtual="[^"]+&part=body" -->\s*</app-root>')
        self.assertIn('src="main-TEST.js"', body)

    def test_csr_and_private_prerenders_are_not_indexed(self):
        self.prepare()
        for relative in ('index.csr.html', 'login/index.html', 'maintenance/index.html'):
            with self.subTest(relative=relative):
                page = (self.browser / relative).read_text(encoding='utf-8')
                self.assertIn('<meta name="robots" content="noindex, follow">', page)
                self.assertNotIn('rel="canonical"', page)
                self.assertNotIn('property="og:', page)
                self.assertNotIn('<!--# include', page)


if __name__ == '__main__':
    unittest.main()
