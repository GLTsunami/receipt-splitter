// Windows opened now and then load when first opened, so the app starts faster. The offline copy
// (sw.js) still holds them, so they open with no internet too.
export const later={
  welcome:()=>import('./welcome.js'),
  splitwise:()=>import('./splitwise.js'),
  theme:()=>import('./theme-picker.js'),
  backup:()=>import('./backup.js'),
};
