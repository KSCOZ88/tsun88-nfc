from pathlib import Path

page = Path("index.html")
html = page.read_text()
start = html.index("  const renderCard=b=>", html.index("function renderFaceOptions()"))
end = html.index("  host.dataset.filterKey=", start)
html = html[:start] + "  portraitGrid.render(host, shown);\n" + html[end:]
html = html.replace("const breedRenderKeys=new WeakMap();", Path("scripts/portrait-grid.js").read_text() + "\nconst breedRenderKeys=new WeakMap();", 1)
html = html.replace("JSON.stringify([filterKey,state.selectedBreedKey,state.selectedBreedColor])",
                    "JSON.stringify([filterKey,state.selectedBreedKey,state.selectedBreedColor,portraitChosen,TsunI18n.locale])", 1)
html = html.replace("</head>", "<style>" + Path("scripts/portrait-grid.css").read_text() + "</style></head>", 1)
page.write_text(html)
