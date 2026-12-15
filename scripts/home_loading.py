"""Defer offscreen work in the assembled storefront without changing its layout."""


def defer_offscreen_media(page, replace_once):
    def replace(old, new):
        nonlocal page
        page = replace_once(page, old, new)

    # The storefront has an older fallback home behind the animated landing
    # page. Don't let the parser fetch that page's superseded hero images.
    for name in ('hero-tag', 'story-illustration'):
        replace(f'<img class="{name}" src="', f'<img class="{name}" loading="lazy" data-fallback="')
    replace('function setStablePreviewImage(img,src,alt){\n  if(!img)return;', """function setStablePreviewImage(img,src,alt){
  if(!img)return;
  if(img.closest('#home')&&document.getElementById('tsunEnterGate'))return;""")
    replace("  const home=/^home/.test(el.id);", """  const home=/^home/.test(el.id);
  if(home&&document.getElementById('tsunEnterGate'))return;""")

    # Browser-native lazy loading can still eagerly request the bottom of the
    # document while the tour hasn't yet been inserted. Keep dimensions intact.
    for image in ('home-wave/pink2', 'lucky-custom-pet-tag-front', 'home-wave/yellow4'):
        replace(f'<img src="/assets/{image}.webp" width=',f'<img data-showcase-src="/assets/{image}.webp" width=')
    start = page.index('  // Warm up while idle, rather than building every book')
    end = page.index("})();",start)
    replace(page[start:end], """  // Keep tap-to-open on the moving tags synchronous. Otherwise build the
  // bookshelf as the user approaches it, including via keyboard or a deep link.
  function onApproach(element, run){
    if(!element)return;
    if(!window.IntersectionObserver){run();return;}
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      observer.disconnect();run();
    },{root:gate,rootMargin:'360px 0px'});
    observer.observe(element);
  }
  // Only measure after the NFC tour has been placed above the shelf.
  document.addEventListener('DOMContentLoaded',()=>{
    onApproach(story,ensureProfileLibrary);
    story.addEventListener('focusin',ensureProfileLibrary,{once:true});
    onApproach(gate.querySelector('.ts-tag-sky'),()=>{
      for(const img of gate.querySelectorAll('[data-showcase-src]')){
        img.src=img.dataset.showcaseSrc;
        img.removeAttribute('data-showcase-src');
      }
    });
  },{once:true});
""")
    # The first scroll on desktop jumps towards the profile. The observer will
    # prepare its shelf while scrolling, rather than competing with the tour.
    replace('function scrollToProfile(){ensureProfileLibrary();gate.scrollTo(',
            'function scrollToProfile(){gate.scrollTo(')
    # Keep video controls, posters for reduced motion and Android's stills.
    # Only the poster attribute causes an unconditional video poster download.
    replace('    video.poster=poster;\n    video.muted=true;', '    video.muted=true;')
    replace("      if(item.kind==='builder')item.scene.closest('.stage')?.classList.toggle('cinematic-preview',enabled(item));",
            """      if(enabled(item)&&!item.video.hasAttribute('poster'))item.video.poster=source(item.kind,'poster');
      if(item.kind==='builder')item.scene.closest('.stage')?.classList.toggle('cinematic-preview',enabled(item));""")
    return page
