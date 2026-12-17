// The AT's QR code, printed on every Portuguese invoice and receipt since 2022: its text in, its facts
// out. No page access. The format is the AT's ("Especificações Técnicas Código de Barras
// Bidimensional"): fields like A:<seller NIF>*B:<buyer NIF>*...*O:<total with VAT>, separated by *.
//   A seller's NIF, B buyer's NIF, C buyer's country, D document type (FS, FT, FR...), E status,
//   F date (YYYYMMDD), G document number, H ATCUD, I1..I8 / J / K: VAT by region and rate,
//   L not subject to VAT, M stamp duty, N total VAT, O total with VAT, P withholding tax, Q hash, R certificate.
const num=v=>{const n=parseFloat(v);return Number.isFinite(n)?Math.round(n*100)/100:null};

// the facts in the code's text, or null when it isn't the AT's code (or is missing its total)
export function parseATQR(text){
  if(typeof text!=='string'||!/^A:\d{9}\*/.test(text.trim()))return null;
  const f={};for(const part of text.trim().split('*')){const i=part.indexOf(':');if(i>0)f[part.slice(0,i)]=part.slice(i+1)}
  const total=num(f.O);if(total==null||!f.F||!/^\d{8}$/.test(f.F))return null;
  const d=f.F;
  return {nif:f.A,buyer:f.B||'',type:f.D||'',date:`${d.slice(0,4)}-${d.slice(4,6)}-${d.slice(6,8)}`,doc:f.G||'',atcud:f.H||'',
    total,vat:num(f.N)||0};
}

// A receipt read from text, put right with the code: its total and date are certain. When the items
// don't add up to that total, the reader's digit check gets the right target (see fixDigits).
export function applyATQR(R,q){
  if(!q)return R;
  R.qr={total:q.total,date:q.date,nif:q.nif};
  if(R.total==null||Math.abs(R.total-q.total)>.005)R.total=q.total;
  if(q.date)R.date=q.date;
  return R;
}
