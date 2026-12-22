// The picture of one item on a list: seen large, replaced or removed (the note window adds it; js/ui/notes.js).
import {tr} from '../lang.js';
import {$} from '../util.js';

const dlg=$('#itp');let acts=null;
// src: the picture's address on this phone; name: the item's text; o: {replace(), remove()}
export function openItemPic(src,name,o){
  acts=o;$('#itpH').textContent=name||tr('Item');$('#itpI').src=src;$('#itpI').alt=tr('Picture of {a}',{a:name||tr('Item')});
  dlg.showModal();$('#itpC').focus();
}
$('#itpR').onclick=()=>{const a=acts;dlg.close();if(a)a.replace()};
$('#itpX').onclick=()=>{const a=acts;dlg.close();if(a)a.remove()};
$('#itpC').onclick=()=>dlg.close();
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
dlg.addEventListener('close',()=>{$('#itpI').removeAttribute('src')});
