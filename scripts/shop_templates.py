"""Connect an individual wave tile or book to the matching editable tag."""

SAMPLE = """
    function showPetProfile(item,variant){
      const {dog,demo}=item, t=value=>TsunI18n.t(value), en=TsunI18n.locale==='en';
      const data={
        profile_language:TsunI18n.locale,base_variant:variant,pet_name:dog.name,
        photo_data:item.portrait,breed:t(item.breed.name),coat_marks:t(dog.color),
        gender:demo.gender,neutered:demo.neutered,birth_date:demo.birth,
        owner_name:demo.owner,owner_phone:demo.phone,backup_owner_name:demo.backup,
        backup_phone:demo.phone,location:t(demo.region),diet:t(demo.diet),
        personality:t(item.personality),clinic:t(demo.clinic),clinic_phone:demo.phone,
        owner_message:en?'Please call my name softly and wait with me somewhere safe. Thank you for helping me get home.':
          '請輕聲叫我的名字，陪我在安全的地方等一等。謝謝你幫我回家。'
      };
      const root=renderScanPreview(profile,data,{sample:true});
      fitPortrait(root.getElementById('avatarImage'),item.portraitFit);
      const birth=root.querySelector('[data-field="birth"]').closest('tr');
      for(const [label,value] of [[en?'Weight':'體重',demo.weightKg.toFixed(1)+' kg'],[en?'Age':'年齡',t(ageFromBirth(demo.birth))]]){
        const row=document.createElement('tr');
        row.append(document.createElement('th'),document.createElement('td'));
        row.children[0].textContent=label;row.children[1].textContent=value;birth.after(row);
      }
      profile.closest('article').setAttribute('aria-label',en?dog.name+' · Sample profile':dog.name+' · 檔案示例');
    }
"""

# Only pass editable artwork choices. A previously saved draft still gets its
# normal resume/discard prompt. Cancelling that prompt clears the one-shot preset.
TEMPLATE = """
    readerCTA.onclick=()=>{
      const {dog}=entries[selected];
      pendingDesign={variant:readerVariant(),breed:dog.key,coat:dog.color};
      bookDialog.close();
      startButton.click();
      const prompt=document.getElementById('tsunResumeDesign');
      if(prompt?.open){
        prompt.addEventListener('close',()=>{pendingDesign=null},{once:true});
        prompt.querySelector('.resume')?.addEventListener('click',()=>{pendingDesign=null},{capture:true,once:true});
      }else pendingDesign=null;
    };
"""

START = """
  let pendingDesign=null;
  function applyPreset(preset){
    const breed=breedByKey(preset.breed);
    if(!breed||!baseVariants[preset.variant])return;
    const coat=normalisePortraitColour(breed.key,preset.coat);
    if(!chooseBaseVariant(preset.variant,()=>{}))return;
    state.breedCategory='all';state.breedSearch='';
    document.getElementById('breedSearch').value='';
    state.selectedBreedKey=breed.key;
    state.selectedBreedColor=breed.colors.includes(coat)?coat:breed.colors[0];
    portraitChosen=true;
    syncNfcBreedFromSelection();
  }
  function startPersonalisation(){
    if(pendingDesign)applyPreset(pendingDesign);
    pendingDesign=null;
"""

def install_templates(page, replace):
    def edit(old,new):
        nonlocal page
        page=replace(page,old,new)
    def section(first,after,new):
        start=page.index(first)
        edit(page[start:page.index(after,start)],new)

    # The shelf uses a profile ID for browsing. A wave tile has its own
    # independent board ID (several colours can share one sample pet).
    edit("base:event.target.closest('.ts-wave-tag')?.dataset.profileBase",
         "base:event.target.closest('.ts-wave-tag')?.dataset.tagBase")
    edit("bookShelfFlow.openByBase(gesture.base);", """const tile=waveDesigns[waveIndex.get(gesture.base)];
      if(tile)bookShelfFlow.openByBase(tile.profileBase,tile.base);""")
    edit("openByBase:key=>openSelectedProfile(entries.findIndex(entry=>entry.key===key))",
         "openByBase:(key,variant)=>openSelectedProfile(entries.findIndex(entry=>entry.key===key),variant)")
    edit('function openSelectedProfile(index=selected){','function openSelectedProfile(index=selected,variant=null){')
    edit('savedTop=gate.scrollTop;openingReader=true;', 'openingVariant=variant;savedTop=gate.scrollTop;openingReader=true;')
    edit('function startPersonalisation(){',START)
    edit("readerCTA.onclick=()=>{bookDialog.close();document.getElementById('tsunEnterBtn').click()};",TEMPLATE)
    edit("readerCTA.textContent=zh?'為我的毛孩建立專屬檔案':'Create my pet’s profile';",
         "readerCTA.textContent=zh?'訂製這款名牌 →':'Customise this design →';")
    # Replace the former demonstration-only document with the scan-safe renderer.
    section("  const root=profile.attachShadow(","  const configs=","")
    edit("""  root.innerHTML='<div style="height:640px" aria-busy="true"></div>';""",'')
    edit('profileLibraryReady=true;root.innerHTML=profileMarkup;','profileLibraryReady=true;')
    section("    const theme=document.createElement('style');theme.id='tsun-book-profile-theme';",
            "    let selected=0,cycle=0",SAMPLE)
    section("      profile.closest('article').setAttribute('aria-label',`",
            "      document.getElementById('tsunProfileLibrary').dataset.selectedBook","")
    section("  root.addEventListener('click',event=>{\n    const link=event.target.closest?.('a');",
            "  // The single-file preview","")
    edit("    function refreshReader(){","""    let openingVariant=null;
    const readerVariant=()=>selected===firstIndex&&openingVariant||entries[selected].key;
    function refreshReader(){
      showPetProfile(entries[selected],readerVariant());""")
    section("      const moreDetails=root.getElementById('tsunHomeProfileMore');",
            "      viewportReader.scrollTop=0;","")
    edit("readerCTA.before(profile.closest('article'));","""readerCTA.before(profile.closest('article'));
    // Keep the primary action accessible while exploring a long sample.
    const actionBar=document.createElement('div');
    actionBar.className='readerActions';actionBar.append(readerCTA);bookDialog.append(actionBar);""")
    edit("    sheet.translate=true;","    sheet.translate=false;")
    edit("</head>","""<style>
#tsunStoryDialog .readerScroll{flex:1;overscroll-behavior:contain}
#tsunStoryDialog .readerActions{background:white;flex:none;padding:10px 16px 14px;border-top:1px solid #dfebef}
#tsunStoryDialog .readerCustom{display:block;width:100%;min-height:48px;margin:0;background:#1e505f;line-height:1.25}
#tsunStoryDialog .readerNotice{margin:6px 0 12px;color:#55747c;font-size:13px}
#tsunStoryDialog .ts-profile-sheet{border:0;box-shadow:none;border-radius:18px 18px 0 0}
</style></head>""")
    return page
