// The app's language: English or European Portuguese. Chosen in the menu (saved on this device), or
// taken from the phone's language. tr() translates; LOC is the locale for numbers, money and dates.
import {pickLang, translator} from './engines/i18n.js';
import {PT} from './lang/pt.js';

const LANGK='receipt-splitter-lang';
let saved='';try{saved=localStorage.getItem(LANGK)||''}catch(e){}
export const LANG=pickLang(saved,navigator.languages||[navigator.language]);
export const LOC=LANG==='pt'?'pt-PT':undefined;
export const tr=translator(LANG==='pt'?PT:null);
// switching language reloads the app, so every page and window is drawn again in it (nothing is lost:
// everything is saved as you go)
export function setLang(l){try{localStorage.setItem(LANGK,l)}catch(e){}location.reload()}
