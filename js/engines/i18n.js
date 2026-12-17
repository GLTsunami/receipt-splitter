// Translation engine. The English text is the key, so the code reads as the app shows it in English.
// No page access.
// tr(text, vars): the text in the dictionary's language, or as it is when the dictionary hasn't got
// it (English), with each {name} filled in from vars. tr.n(n, one, many, vars) picks the form for n
// ({n} is filled in too). tr.has(text) says whether the dictionary has the text.
export function translator(dict){
  const fill=(s,v)=>v?s.replace(/\{(\w+)\}/g,(m,k)=>v[k]!=null?String(v[k]):m):s;
  const has=s=>!!dict&&Object.hasOwn(dict,s);
  const tr=(s,v)=>fill(has(s)?dict[s]:s,v);
  tr.n=(n,one,many,v)=>tr(n===1?one:many,{n,...v});     // Portuguese, like English: 1 is singular, 0 plural
  tr.has=has;
  return tr;
}

// The language to use: the one chosen in the app; else the first of the device's languages the app has;
// else English. js/theme.js does the same before the page draws, so keep the two alike.
export function pickLang(saved,langs,have=['en','pt']){
  if(have.includes(saved))return saved;
  for(const l of langs||[]){const k=String(l).slice(0,2).toLowerCase();if(have.includes(k))return k}
  return 'en';
}
