const Keys={
  primary:(event,platform)=>platform==="darwin"?event.metaKey && !event.ctrlKey:event.ctrlKey,
  label:(text,platform)=>platform==="darwin"?text.replace(/ctrl\+tab/gi,"⌘+Shift+]").replace(/\bctrl\b/gi,"⌘"):text,
  controls(root,platform){
    if(platform!=="darwin")return;
    for(const el of root.querySelectorAll("[title]"))el.title=this.label(el.title,platform);
    for(const el of root.querySelectorAll(".chint b,.hints b,#settings .fine"))
      if(/Ctrl\+/i.test(el.textContent) && !el.children.length)el.textContent=this.label(el.textContent,platform);
  }
};
if(typeof module!=="undefined")module.exports=Keys;
