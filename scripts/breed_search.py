"""Add local breed nicknames and a contact option to the portrait picker."""

STYLE = """<style>
#portraitSuggestions{font-size:13px;line-height:1.5;margin:6px 0 10px;color:#406072}
#panel-face .breed-empty{font-size:14px;line-height:1.55;color:#406072;padding:17px 12px;background:#f5fafb;border:1px solid #dbeaec;border-radius:18px}
#panel-face .breed-empty [data-all-sizes]{margin-top:9px;min-height:44px;font-size:14px;padding:0 16px}
#panel-face .breed-empty strong{display:block;font-size:16px;color:#203f4d}
#panel-face .breed-empty a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 19px;color:#fff;background:#196753;border-radius:24px;text-decoration:none;font-weight:650;margin-top:12px}
#panel-face .breed-empty .portrait-web{background:none;color:#196753;text-decoration:underline;margin:0}
#panel-face .breed-empty [hidden]{display:none}
</style>"""

SEARCH = r"""
const portraitSearch=(()=>{
  // Keep search-only names separate from the catalogue and order records.
  const localNames={
    'corgi-pembroke':['哥基','哥基犬','威爾斯哥基','威尔斯哥基','Welsh Corgi','Pembroke Welsh Corgi'],
    pomeranian:['松鼠狗','松鼠犬','Pom'],
    poodle:['貴婦狗','贵妇狗','貴婦犬','贵妇犬','貴賓狗','贵宾狗','貴賓犬','贵宾犬','Toy Poodle','Mini Poodle','Teddy'],
    'french-bulldog':['法鬥','法鬥狗','法國老虎狗','法国老虎狗','Frenchie'],
    pug:['八哥犬','八哥狗','巴哥狗','Pug dog'],
    dachshund:['臘腸狗','腊肠狗','香腸狗','香肠狗','Sausage dog'],
    'mini-schnauzer':['史納莎','史纳莎','迷你史納莎','迷你史纳莎','小型雪納瑞','小型雪纳瑞','Miniature Schnauzer'],
    yorkshire:['約瑟爹利','约瑟爹利','Yorkie'],
    'jack-russell':['積羅素','积罗素','Jack Russell Terrier'],
    'golden-retriever':['金毛尋回犬','金毛尋回狗','金毛寻回狗','黃金獵犬','黄金猎犬'],
    labrador:['拉布拉多尋回犬','拉布拉多寻回犬','Labrador Retriever'],
    'shih-tzu':['西施狗','Shih Tzu'],
    'border-collie':['邊牧','邊境牧羊犬','Border Collie'],
    husky:['哈士奇犬','西伯利亞雪橇犬','Siberian Husky'],
    'native-medium':['中華田園犬','Chinese village dog','Chinese rural dog']
  };
  const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[\s_\-‐‑–—]+/g,'');
  const tang=new Set(['唐狗','唐犬','香港唐狗','香港唐犬','唐狗仔','hongkongdog','hongkongmongrel','tonggau','tonggou','tongdog']);
  const mixed=new Set(['混種','混种','混種狗狗','混种狗狗','混種小狗','混种小狗','混種狗仔','混种狗仔','混種犬','混种犬','混種狗','混种狗','混血','混血犬','混血狗','米克斯','雜種狗','杂种狗','mix','mixed','mixbreed','mixedbreed','mixedbreeddog','mixdog','mixedbreeds','crossbreed','mongrel','mutt']);
  function results(query){
    const q=normalize(query);
    const related=tang.has(q)||mixed.has(q);
    // These are visual suggestions only. Never auto-select a breed.
    const choices=tang.has(q) ? ['native-medium','shiba','akita','labrador']
        : ['native-medium','poodle','shiba','labrador','tu-song','border-collie','golden-retriever','chihuahua'];
    const breeds=related ? choices.map(breedByKey).filter(Boolean) : breedCatalog.filter(b=>{
      if(!q)return true;
      const names=[b.key,b.name,...b.aliases,...b.colors];
      return (localNames[b.key]||[]).some(name=>normalize(name).includes(q)) ||
        names.some(name=>[name,TsunI18n.t(name,'zh-Hant'),TsunI18n.t(name,'en')].some(value=>normalize(value).includes(q)));
    });
    const shown=breeds.filter(b=>state.breedCategory==='all'||b.size===state.breedCategory);
    return {shown,related,otherSize:breeds.length&&!shown.length};
  }
  function showHelp(result){
    const en=TsunI18n.locale==='en';
    const note=document.getElementById('portraitSuggestions');
    note.hidden=!result.related||!result.shown.length;
    if(!note.hidden)note.textContent=en?'Similar portraits. Your profile will show the selected breed. You can edit it after payment.':'相似頭像 · 檔案會顯示所選犬種，付款後可修改。';
    const empty=document.getElementById('portraitHelp');
    empty.hidden=!!result.shown.length;
    if(empty.hidden)return;
    const all=empty.querySelector('[data-all-sizes]');
    all.hidden=!result.otherSize;
    all.textContent=en?'Show all sizes':'查看所有體型';
    all.onclick=()=>{state.breedCategory='all';renderAll()};
    empty.querySelector('strong').textContent=result.otherSize
      ? (en?'A different size matches this search.':'其他體型有符合的頭像。')
      : en?'Can’t find a portrait that looks like your dog?':'找不到跟牠相似的頭像？';
    empty.querySelector('span').hidden=!!result.otherSize;
    empty.querySelector('span').textContent=en?'Send us a photo and we’ll help.':'傳一張牠的照片給我們吧。';
    // Reuse the site's WhatsApp destination and its iPhone web fallback.
    const link=empty.querySelector('[data-contact]'),web=empty.querySelector('.portrait-web');
    const support=document.querySelector('#tsunPaymentHelp .ts-payment-help');
    link.textContent=en?'Chat on WhatsApp':'WhatsApp 聯絡我們';
    link.href=support.href;
    link.target=support.target||'_self';
    web.hidden=true;
    web.href=document.querySelector('#tsunPaymentHelp .ts-payment-web').href;
    web.textContent=en?'App didn’t open? Try the web link':'App 沒有開啟？改用網頁連結';
    link.onclick=()=>{web.hidden=link.protocol!=='whatsapp:'};
  }
  return {results,showHelp};
})();
"""

NOTICES = """<div id="portraitSuggestions" translate="no" role="status" hidden></div>
<div class="breed-empty" id="portraitHelp" translate="no" hidden>
  <strong role="status"></strong><span></span>
  <div><button type="button" class="breed-category-btn" data-all-sizes hidden></button></div>
  <a data-contact rel="noopener noreferrer"></a>
  <div><a class="portrait-web" rel="noopener noreferrer" target="_blank" hidden></a></div>
</div>"""


def install_search(page, replace):
    page = replace(page, '</head>', STYLE + '</head>')
    grid = '<div class="breed-library" id="breedLibrary">'
    page = replace(page, grid, NOTICES + grid)
    page = replace(page, """ || '<div class="breed-empty">没有找到匹配的犬种，换个关键词试试。</div>'""", '')
    marker = 'const breedRenderKeys=new WeakMap();'
    page = replace(page, marker, SEARCH + marker)
    start = page.index("  const q=(state.breedSearch||'').trim().toLowerCase();")
    stop = page.index('  portraitGrid.render(host, shown);', start)
    return replace(page, page[start:stop], """  const result=portraitSearch.results(state.breedSearch||'');
  const {shown}=result;
  portraitSearch.showHelp(result);
""")
