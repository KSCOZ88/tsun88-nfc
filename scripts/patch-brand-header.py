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
page.write_text((source[:start] + header + source[end:]).replace('</head>', style + '</head>', 1))
