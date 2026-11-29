from pathlib import Path

page = Path("index.html")
source = page.read_text()
start = source.index('<header class="topbar">')
end = source.index('</header>', start)
header = source[start:end]
language = header[header.index('<div class="ts-language-switch"'):]
paw = '<span class="paw" aria-hidden="true">🐾</span>'
brand = f'<button type="button" class="brand" data-go="home">{paw}<span class="brand-name">8TSUN8</span>{paw}</button>'
header = '<header class="topbar">' + brand + '<nav>' + language
style = '<style>.topbar button.brand{background:transparent;border:0;padding:0;min-height:44px;font:inherit;cursor:pointer}.topbar button.brand .paw{display:grid}</style>'
# The animated welcome screen has its own brand link.
intro = '<span class="ts-intro-paw" aria-hidden="true">🐾</span>'
wordmark = intro + '<span>8 TSUN 8</span>'
assert source.count(wordmark) == 1
updated = source[:start] + header + source[end:]
updated = updated.replace(wordmark, wordmark + intro)
page.write_text(updated.replace('</head>', style + '</head>', 1))
