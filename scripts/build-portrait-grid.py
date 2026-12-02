from pathlib import Path

page = Path("index.html")
html = page.read_text()
start = html.index("  const renderCard=b=>", html.index("function renderFaceOptions()"))
end = html.index("  host.dataset.filterKey=", start)
html = html[:start] + "  portraitGrid.render(host, shown);\n" + html[end:]
html = html.replace("const breedRenderKeys=new WeakMap();", Path("scripts/portrait-grid.js").read_text() + "\nconst breedRenderKeys=new WeakMap();", 1)
html = html.replace("JSON.stringify([filterKey,state.selectedBreedKey,state.selectedBreedColor])",
                    "JSON.stringify([filterKey,state.selectedBreedKey,state.selectedBreedColor,portraitChosen,TsunI18n.locale])", 1)
# Both the initial render and subsequent colour changes use the same tag artwork.
layer_line, = (line for line in html.splitlines() if "const dogLayer=" in line)
layer_function = "function tagPortraitMarkup(){\n" + layer_line.strip().replace("const dogLayer=", "return ") + "\n}\n"
html = html.replace(layer_line, "    const dogLayer=tagPortraitMarkup();", 1)
html = html.replace("function renderBoard(", layer_function + "function renderBoard(", 1)
layout_check = "  if(!intact||previous.layoutKey!==layoutKey){"
if html.count(layout_check) != 1:
    raise ValueError("Builder layout check missing or ambiguous")
html = html.replace(layout_check, """  if(intact && el.id==='builderPreview' && side==='front' &&
      previous.layoutKey!==layoutKey && previous.nameKey===nameKey && previous.decorKey===decorKey){
    portraitGrid.updateBoard(el,tagPortraitMarkup());
  }else if(!intact||previous.layoutKey!==layoutKey){""", 1)
html = html.replace("</head>", "<style>" + Path("scripts/portrait-grid.css").read_text() + "</style></head>", 1)
page.write_text(html)
