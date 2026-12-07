"""Fold the existing mobile step and filter controls into one disclosure."""
from pathlib import Path

page = Path("index.html")
source = page.read_text()
start = source.index('<script id="tsun-sticky-selectors-controller-R68">')
end = source.index('</script>', start)
controller = source[start:end]
marker = " const panels=new MutationObserver(sync);"
assert controller.count(marker) == 1
disclosure = """
 const toggle = document.createElement('button');
 toggle.type = 'button';
 toggle.className = 'mobile-selector-toggle';
 const current = document.createElement('strong');
 const action = document.createElement('span');
 const actionLabel = document.createElement('span');
 const chevron = document.createElement('span');
 chevron.className = 'mobile-selector-chevron';
 chevron.setAttribute('aria-hidden', 'true');
 action.append(actionLabel, chevron);
 toggle.append(current, action);
 dock.prepend(toggle);
 tabs.id = 'mobile-builder-steps';

 function refreshToggle() {
  const active = tabs.querySelector('.tab.active') || tabs.querySelector('.tab');
  const chinese = document.documentElement.lang.startsWith('zh');
  const labels = chinese
   ? ['狗狗頭像', '底板配色', '正面裝飾', '背面裝飾']
   : ['Dog portrait', 'Tag colours', 'Front charms', 'Back charms'];
  const index = Number(active.dataset.stepNumber) - 1;
  current.textContent = (index + 1) + '/4 · ' + labels[index];
  const expanded = dock.classList.contains('selectors-open');
  const hasFilters = index < 2;
  actionLabel.textContent = expanded ? (chinese ? '收起' : 'Close')
   : hasFilters ? (chinese ? '步驟與篩選' : 'Steps & filters')
   : (chinese ? '切換步驟' : 'Steps');
  chevron.textContent = expanded ? '▴' : '▾';
  toggle.setAttribute('aria-expanded', String(expanded));
  const ids = [tabs.id];
  for (const slot of slots) {
   if (!slot.group) continue;
   slot.group.id = 'mobile-selector-' + slot.kind;
   ids.push(slot.group.id);
  }
  toggle.setAttribute('aria-controls', ids.join(' '));
 }
 function setExpanded(expanded) {
  dock.classList.toggle('selectors-open', expanded);
  refreshToggle();
  measure();
 }
 toggle.addEventListener('click', () => setExpanded(!dock.classList.contains('selectors-open')));
 dock.addEventListener('click', event => {
  if (!event.target.closest('.tabs button, .mobile-builder-submenu button')) return;
  // Let the original control finish its selection before collapsing it.
  queueMicrotask(() => {
   setExpanded(false);
   if(toggle.offsetWidth)toggle.focus({preventScroll:true});
  });
 }, true);
 dock.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
   setExpanded(false);
   if(toggle.offsetWidth)toggle.focus({preventScroll:true});
  }
 });
 new MutationObserver(() => {
  setExpanded(false);
 }).observe(tabs, {subtree:true, attributes:true, attributeFilter:['class']});
 new MutationObserver(refreshToggle).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});
 new MutationObserver(() => {
  if (!page.classList.contains('active')) setExpanded(false);
 }).observe(page, {attributes:true, attributeFilter:['class']});
 media.addEventListener('change', () => setExpanded(false));
"""
controller = controller.replace(marker, disclosure + marker)
controller = controller.replace(' sync();\n})();', ' sync();\n refreshToggle();\n})();')
style = """<style>
@media(max-width:760px){
 #customize .mobile-builder-nav:not(.selectors-open)>.tabs,
 #customize .mobile-builder-nav:not(.selectors-open)>.mobile-builder-submenu{display:none!important}
 #customize .controls>.mobile-builder-nav:not(.selectors-open){padding:0 8px}
 #customize .mobile-selector-toggle{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;min-height:44px;padding:6px 8px;border:0;background:white;color:#25495b;cursor:pointer;text-align:start;font:inherit}
 #customize .mobile-selector-toggle>span{display:flex;align-items:center;gap:6px}
 #customize .mobile-selector-toggle .mobile-selector-chevron{font-size:24px;line-height:1}
 #customize .mobile-selector-toggle strong{font-size:14px}
 #customize .mobile-selector-toggle span{font-size:13px;color:#365f70}
}
</style>"""
page.write_text(source[:start] + style + controller + source[end:])
