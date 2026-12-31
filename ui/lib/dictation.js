function dictation(platform,mode,flow) {
  if(mode==="off" || !["win32","darwin"].includes(platform))return "";
  if(mode==="wispr" && !flow)return "";
  if(flow && mode!=="system")return "Wispr Flow";
  return platform==="win32"?"Windows voice typing":"Apple Dictation";
}
if(typeof module!=="undefined")module.exports=dictation;
