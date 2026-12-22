# Receipt splitter: notes for Claude

Read this first in any session on this repository. It holds the decisions and working rules agreed
with the owner while the app was built, so a new session (on another computer, or in the cloud)
works the same way. Keep it current: when the owner decides something new, add it here in the same
commit. This repository is public (GitHub Pages serves it), so never put personal details here:
no names, emails, addresses or account ids.

## What it is

A web app (PWA) for two people who share expenses: it reads a shop receipt (PDF or photo), lets
them tap whose each item is, and keeps a shared Splitwise-style ledger between their two phones.
Live at https://gltsunami.github.io/receipt-splitter/ (GitHub Pages from `main`).
Used on phones (mainly Android) and on PC.

It is growing into the couple's **home hub**: a set of everyday tools in one app. Expenses and receipts
came first; shared notes and lists (a shopping list) next; then a calendar, chores, a meal planner and
home documents (under the More tab). More tools will follow: give each its own page, engine, `js/ui/`
module, a place on Home or More, tests and Portuguese, the way these are built.

## Rules that are not up for change

- **Works fully offline, no AI and no network dependency for its core.** Receipts are read on the
  device: PDF text with pdf.js, photos with Tesseract (`por`). All libraries are vendored in
  `vendor/`. Online is the base layer (Firebase sync), offline the fallback: local-first, every
  change is saved on the device and synced when there is internet.
- **Every change bumps `VERSION` in `sw.js`**, or installed copies keep the old app. Any new file the
  app needs must also be added to `FILES` in `sw.js`.
- **Commit and push yourself** after each finished change, without asking: the owner wants no step on
  their side. Write a clear commit message (title plus a short list). In PowerShell 5.1, don't put
  double quotes inside a commit message (it breaks the argument). If pushing needs a sign-in on a new
  computer, ask the owner to do it once.
- **The split adds up to what was paid at the till** by default (basis `'paid'`): each person pays in
  proportion to their items. Splitting the cost after loyalty savings is only an opt-in setting. The
  owner once reported the other way as a bug, because they check against the receipt total.
- **Firestore rules:** when `firestore.rules` changes, the owner must paste it into the Firebase
  console (Firestore Database, Rules, Publish). Tell them in your answer; you can't publish it.
- Plain, friendly wording in the UI; no jargon. Respect `prefers-reduced-motion`.
- **Two languages, English and European Portuguese, always both complete.** Every text the app shows
  goes through `tr()` (or `tr.n()` for singular and plural) and has its Portuguese in `js/lang/pt.js`:
  Portugal's Portuguese (talão, despesa, telemóvel, partilhar, ecrã), informal "tu". Write the English
  text with `{names}` for what changes (`tr('{a} owes {b} {n}',{a,b,n})`), never built with `${}`, so
  each language can put the words in its own order. Money, numbers and dates use `LOC`.
  `npm test` fails when a text has no Portuguese or a translation is left over.
- **Accessible in every theme:** text contrast at least 4.5:1 in all themes, light and dark (muted text
  on a tinted background uses `--mute2`, not `--mute`); every control has a name that includes its
  visible text (extra words for screen readers go in a `.vh` span, which is read but not shown); every
  form field has a label; headings go in order; anything focusable shows a clear focus mark.
- **Modular, with engines wherever possible.** New logic goes in an engine in `js/engines/`: plain
  functions that take what they work on as arguments and return a result, with no page, storage or
  app-state access, and a unit test in `tests/`. The screen side goes in the `js/ui/` module of its page
  or window (a new module for a new page or window), and only calls engines and `js/state.js`. Don't
  put logic back into `index.html`. Add every new file to `FILES` in `sw.js`.

## Files

- `index.html`: the page's markup only. `css/app.css`: all the styles. `js/theme.js`: the theme,
  a classic script in `<head>` so it applies before the page draws.
- `js/`: the app as ES modules, no build step (browsers load them as they are). `js/main.js` starts it.
  - `js/engines/`: the logic, with no page or storage access, so it can be tested in Node:
    `receipt.js` (reading receipts), `split.js` (`calc(R,o)`), `notes.js` (notes and lists, merging), `prices.js` (price
    memory), `aisles.js` (shopping lists by aisle), `search.js` (searching everything), `gcal.js` (Google Calendar), `hub.js` (the home hub's
    records), `calendar.js` (dates, repeats, chores due, documents, agenda, reminders), `shopping.js` (receipt and list matching,
    meals), `ledger.js` (balance, categories, monthly
    copies, item memory, checking outside data), `splitwise.js` (CSV import), `export.js` (backup file and spreadsheet), `files.js` (pdf.js,
    Tesseract, the receipt picture; browser only), `pics.js` (the IndexedDB picture store).
  - `js/state.js`: `S`, `LG`, `SYNC` and saving. Each is one object, changed in place and never
    replaced (an imported binding can't be reassigned).
  - `js/ui/`: one module per page or window (`split`, `expenses`, `home`, `notes`, `editor`, `account`, `welcome`,
    `backup`, `splitwise`, `router`, `theme-picker`, `pictures`, `feedback`; the hub: `hub`, `more`, `calendar`, `event`,
    `chores`, `meals`, `docs`, `shopping`, `reminders`, `gcal`, `prices`, `aisles`; `find`: searching everything).
  - `js/ui/later.js`: the windows that load on first use (see Start-up speed below).
  - `js/lang.js`: the language in use (`LANG`), `tr()` and `LOC`; `js/lang/pt.js`: the Portuguese
    dictionary; `js/engines/i18n.js`: the translation engine; `js/ui/translate.js`: puts the text of
    `index.html` into the language at start.
  - `js/util.js`: small helpers (`$`, `esc`, `r2`, `norm`, `calm`, dates).
  - Engines get what they work on as arguments (`balance(live())`, `applyMemory(R,live())`,
    `dueCopies(entries,today)`, `ocr(blobs,say)`), so keep page and state access in `js/ui/`.
  - A `let` another module needs to change stays in its module behind a function (e.g. `showRc`,
    `foldSaved` in `ui/split.js`).
- `sw.js`: service worker, cache-first, `VERSION` and `FILES` (every file in `css/` and `js/` is listed).
- `sync.js`: Firebase side (ES module, `window.RSSync`); talks to the app through `window.RSApp`
  (defined in `js/ui/account.js`). It loads after `js/main.js`.
- `package.json`, `eslint.config.js`, `tests/`, `tools/`: developer tools only; the app needs no npm packages.
- `firebase-config.js`: Firebase project settings (null config = sync off).
- `firestore.rules`: access rules (see above).
- `manifest.webmanifest`, icons; `vendor/`: pdf.js, Tesseract and its Portuguese data, Firebase.

## How the main parts work

- **State:** `S` (current receipt, names, settings) in localStorage `receipt-splitter-v1`; the
  ledger `LG` in `receipt-splitter-ledger` (`{v:1, entries, hid}`). `save()` and `lsave()` persist.
- **Receipt model:** `{store, date, currency, subtotal, total, items:[{id,name,label,qty,price,discount,who:'a'|'b'|'s'}],
  adjustments:[{label,amount,kind:'discount'|'payment'|'fee',on}], raw, pic?, savedId?, sample?, none?}`.
  A fee is stored as a negative adjustment amount (it adds to the bill). `calc()` does the split.
- **Utility bills** (`parseBill`, tried first by `parseReceipt`): a text with utility words (eletricidade, kWh,
  leituras, período de faturação...) is read as a bill: what is due ("Quanto tenho a pagar?", "Total a pagar") made of
  its invoices ("Fatura nº … Valor: 51,05 €", each named by the line above, e.g. Eletricidade, Contribuição Audiovisual),
  used only when they add up to what is due (else one line with what is due). The store is the company (EDP, Galp...).
  Meter readings and tariff lines are never items. A shop receipt that only names a company isn't a bill.
- **Reading receipts:** `parseReceipt(text)` runs three readers: `parseShop` (Continente-style till
  receipts), `parseOnline` (Uber Eats and other delivery or online orders), `parseGeneric` (any other
  receipt or invoice, Portuguese and English; delivery apps' order pages like Bolt Food: "Item total" is the items'
  subtotal, a "Subtotal" after it is only a check, discounts and fees after it adjust the bill, the restaurant is the
  line above "Delivered"/"Order #", reading stops at the payment line). `rscore()` keeps the one whose items add up to the
  receipt's own subtotal or total, with clean item names. When a receipt reads wrong, add a test case
  for it rather than special-casing one shop. `tidyLine` first removes the marks a photo leaves at
  line ends. Photos also go through `fixDigits`: the receipt's arithmetic settles a misread saving or
  total (`fixByArithmetic`), and one misread digit (3/8/9, 0/6...) is fixed when exactly one explains
  the difference, or flagged when several could.
- **Reading a photo** (`handle` in `ui/split.js`): the AT QR code first (`readQR` in `engines/files.js`:
  the phone's BarcodeDetector, else `vendor/jsQR.min.js`; `engines/atqr.js` reads it). It gives a
  certain total and date, and the receipt check says "Total confirmed by the receipt's QR code".
  Receipts from before 2022 have no code. A dark-mode screenshot (`screenLook` in `engines/image.js`: mostly one
  flat dark shade with little bright area; no paper photo or scan is) skips the paper steps: it is only enlarged,
  turned dark-on-light (`invert`) and made black and white. Light screenshots go the usual way (a clean scan looks
  the same). A screenshot's small amounts can lose their comma ("181 €"): `restoreCents` puts it back when the
  receipt's other amounts have cents (on till receipts also before a tax letter: "249 A"), a 7 read as a slash
  ("2,/9A") and a run-together quantity line ("2Xx3,79") are mended, and a price with a stray figure ("2,719 A")
  keeps its three possible readings (`strayFigures`) so the receipt's arithmetic picks one (`useAlts`, `fixDigits`).
  Tested on screenshots of all bench layouts in light and dark mode (bench levels `light`, `dark`): 72/72 on a
  fresh set never tuned on (December 2026); paper photos and scans unchanged (scans 20/20, photos 18/20, phone 15/20).
  Then Tesseract reads the photo prepared by `prepare()`:
  the paper cut out of the table, the tilt measured on a small black-and-white copy and the grey photo
  turned, the table blanked, light evened out, then black and white judged locally (Sauvola), with the
  pixel maths in `engines/image.js`. `READS` lists the ways of reading in order; the next is tried only
  when the items don't add up (`reconciles`), and `bestReading` keeps the reading that adds up (always
  preferred), else the one that reads best. Savings: one printed negative came off at the till (`till`);
  a positive "Desconto Cartão" or "Acumula Cartão" went onto the card, so the total is the prices before
  it. Both count as the item's saving for the split, as before.
- **Receipt bench** (`tools/receipt-bench/`, see its README): invented Portuguese receipts in ten shop
  layouts, damaged like scans and phone photos, read with the app's own reader and scored. Use it for
  any change to reading photos, and keep `tests/ocr-readings.json` (real readings that must stay right)
  up to date from it. The owner's real photos stay outside the repository.
- **Ledger entries:** expense `{id,type:'expense',desc,amount,date,paidBy,method,owe:{a,b},val,items?,itemsOwe?,pct?,rc?,pic?,cat?,rep?,src?,by?,created,updated,deleted}`,
  payment `{type:'payment',from,amount,...}`. Deleting sets `deleted` (soft, with undo). `rc` is the
  full receipt so either phone can reopen it exactly as split. `cleanEntry`/`cleanRc` check every
  field of anything coming from outside (sync, backups, imports).
- **Categories:** `cat` is one of `CATS` (groc, eat, home, bills, trans, fun, health, other). `catOf(e)` uses
  it, or guesses from the description (`guessCat`); Splitwise imports map Splitwise's category (`swCat`).
- **Monthly expenses:** `rep:'YYYY-MM'` on an expense is the first month to copy it into. `runRepeats()`
  makes each month's copy with id `<id>r<YYYYMM>` and `src` = the original, so both phones make the same
  one and a deleted copy (tombstone) isn't made again. With a shared list it waits until the server has
  answered once. Unticking "Repeats every month" (on the original or any copy) removes `rep`.
- **Item memory:** `applyMemory(R)` sets each newly read item to whoever had it most often in saved
  receipts (matched on the item name without case or accents; ties stay shared), marked "as last time".
- **Sharing into the app:** `share_target` in the manifest posts to `./share-target`; `sw.js` keeps the
  files in the `receipt-splitter-shared` cache and opens `#split-shared`, where the page reads them.
  "Take a photo" (`capture`) shows on touch screens only.
- **Invites:** the link is `#join-<code>?a=<name>&b=<name>&i=<who sent it>`. The person invited gets no
  tour, is greeted by name with one Google button, and sees the balance once joined. Older links without
  the names still work. On first run without an invite, the tour is followed by "Who's splitting?" (names).
- **Sync:** Firestore `households/{hid}/entries` (and `/notes`, see Notes), merged by id, newer `updated` wins, never deletes
  locally. One household = the two people; the second joins once with an invite link.
- **Receipt pictures:** a small grey WebP/JPEG (under 160 KB) of each receipt read, kept in IndexedDB
  (`receipt-splitter-pics`) and in Firestore `households/{hid}/pics`, which nothing listens to: a
  picture is fetched only when someone opens it, so the list stays fast. The expense only stores its
  id (`rc.pic`). `tidyPics()` removes unsaved ones after 2 days, those of deleted expenses and of
  expenses over a year old, and keeps at most 30 cloud-backed pictures per phone.
  Any expense can get a picture afterwards ("Add a receipt picture" in its window, also before saving a
  new one) or have it replaced (the old one is removed from the shared list). A receipt keeps it in
  `rc.pic`, any other expense in `pic`: always read it with `picOf(e)` and set it with `setPic(e,id)`.
  On the Split page, "Add picture" adds one to a typed-in receipt or one read before pictures existed.
  A picture that finishes after the expense was saved is linked to it when ready.
- **Splitwise import:** reads Splitwise's CSV export; debts paid back come in as payments.
- **Notes** (`#notes`, `js/ui/notes.js`, engine `js/engines/notes.js`): notes and checklists, like Google
  Keep: pinned, coloured (a tint of the theme's card colour), searchable, a card on Home with the pinned
  and latest. Note `{id,title,body,list,items:[{id,text,done,o,u,x?}],pinned,color,created,updated,by,deleted,t}`:
  `t` holds when each field last changed and each item its own `u`, so `mergeNote` keeps the newest of
  each field and item and both phones can change one list at once (one ticks, the other adds) without
  losing either. Removed items keep `x` for 30 days (`compact`). Always change a note through the engine
  (`edit`, `addItem`, `setItem`, `removeItem`, `toList`...), never by hand. Saved in localStorage
  `receipt-splitter-notes`, synced in Firestore `households/{hid}/notes` (sync.js sends what
  `mergeNotes` says is newer here); typing is sent 0.7 s after it stops. A new note is kept only once
  something is in it, and one left empty is deleted on closing. Deleting has undo. "New since you last
  looked" works for notes too (`notesNews`, `receipt-splitter-seen-notes`). Backups include the notes.
  On phones the Split receipt tab is labelled just "Split" so four tabs fit; with a fifth tool, move the
  tabs to a bottom bar with icons.
  One "+ New" button (Notes page and Home) opens a menu of kinds, as in Keep: Text, List, Image, Drawing,
  Audio. Any note can also get pictures, drawings and voice recordings from its window's buttons:
  `media` on the note `[{id,kind:'image'|'drawing'|'audio',type,w?,h?,dur?,o,u,x?}]`, merged per item
  like list items (`addMedia`, `replaceMedia`, `removeMedia`). The files are kept like receipt pictures
  (IndexedDB `receipt-splitter-pics`, Firestore `pics` under the same id; `ui/notemedia.js`): pictures
  in colour up to 1600 px (`makeImage`, under `MEDIA_MAX`), recordings with MediaRecorder at 24 kbit/s,
  at most 3 minutes. `tidyPics` keeps every file a note has, and those removed for 2 days (undo), then
  deletes them here and in the shared list. The drawing pad is `ui/draw.js` (engine `engines/ink.js`);
  drawing on a drawing again saves a new picture in its place. Labels: `labels` on a note, a synced
  field (`setLabels`, `renameLabel`, `removeLabel`, `allLabels` in the engine; `ui/labels.js`): chips
  above the notes show one label's notes, the note window chooses or makes labels, "Edit labels"
  renames or deletes one on all notes. Two phones changing the same note's labels at once: the later wins.
  Every card shows its pin (`.npin`, outline or filled) next to the button that opens it (`.nopen`):
  a tap pins or unpins it there.
  A list item can have one picture (`pic` {id,w,h} on the item, set with `setItem(n,id,{pic})`, merged with the
  item like its text): the camera button on each item adds one (`#itpF`), its thumbnail opens it large with Replace
  and Remove (`ui/itempic.js`). The file is kept like note pictures; `tidyPics` keeps it while the item is on the
  list (and 2 days after it goes, for undo). Cards mark items with a picture; turning a list into text moves the
  items' pictures to the note.
  Order: items and notes are put in order by dragging (`js/ui/drag.js`, pointer events so it works with a
  finger: the browser's own drag and drop doesn't on Android). Items have a grip (touch starts at once;
  the text box never starts a drag); a card is held still for 0.35 s first, so a swipe still scrolls and a
  tap still opens it. A card dropped among the pinned ones is pinned. Keyboard: arrows on a grip, Alt and
  an arrow on a card; each move is announced. An item's place is `o` (`moveItem`); a note's is `rank`, a
  synced field (`moveNote`, higher first, new notes go first; notes from before have none and sort by
  `updated`). Places between neighbours are halfway (`between`), numbered again when no room is left.
  Not while searching. An existing list opens at its top without the keyboard; a new one is ready to type.
  Choosing several notes: "Select" on the Notes page; a tap then chooses a card instead of opening it (the
  pins give way to a tick), a bar shows how many, "Select all" and Delete (one undo brings them all back;
  `setDeleted` in the engine). Done, Escape or leaving the page stops it. No dragging meanwhile.
- **Home hub tools** (More tab, `#more`: Calendar `#calendar`, Chores `#chores`, Meals `#meals`, Documents `#docs`).
  All four keep their things in one list of records (`js/engines/hub.js`): `{id,kind:'event'|'chore'|'meal'|'doc',
  created,updated,by,deleted,t,...}` with each kind's fields in `SCHEMA` (cleaned on the way in). `t` holds when each
  field changed and `mergeRecord` keeps the newest of each, like notes. Saved in localStorage `receipt-splitter-hub`,
  synced in Firestore `households/{hid}/hub` (`ui/hub.js`: `addRecord`, `editRecord`, `removeRecord` with undo,
  `applyHub`; pages register with `onHub` and draw again on any change). Backups include them.
  Event: title, date, time ('' all day), repeat (day, week, month: same day or the month's last, year), who ('' both),
  remind ('', at, 10m, 1h, 1d), note. Chore: every N days/weeks/months, turn (alt takes turns: the other one after each
  time; any; a; b), start (first due, or a new due day set by hand), last and lastBy (Done), remind. Next due = last +
  interval. Meal: one per day and slot (lunch, dinner), id `mealId(day,slot)` so both phones fill the same one; title
  and ingredients (one a line); a meal's name made before brings its ingredients. Document: title, kind, expires,
  remind (days before), note, pics (photos kept like note pictures; `tidyPics` keeps them while the document exists).
  `agenda()` puts events, chores due (late ones on today) and documents running out in one list: the Calendar page
  (month grid, the chosen day, the next 30 days) and the "This week" card on Home. The More tab gets a dot when a chore
  or an event is due today.
  Reminders (`ui/reminders.js`, `reminders()` in the engine; keys are the same on both phones and each time): checked
  every minute while the app is open, shown as notifications once allowed (More page), else as a message. The next
  week's go into the cache `receipt-splitter-reminders`, and `sw.js` shows due ones on `periodicsync` (an installed
  app, when the phone allows it, about once or twice a day), so a closed app's reminder can come late. A notification
  only goes to whoever it is for (an event's who, the chore's turn).
  Shopping list links (`engines/shopping.js`, `ui/shopping.js`): after a new receipt is added to the expenses, the
  items still to buy on any list that its lines seem to have bought (every word of the item in one line; receipt
  abbreviations and plurals allowed) are offered to tick off. Meals' ingredients go to the shopping list (`shoppingList`:
  one called Shopping list or Compras, else the first pinned list, else a new one), leaving out those already on it.
  Google Calendar, both ways (More page; engine `engines/gcal.js`, page side `ui/gcal.js`): each person
  connects their own Google account and chooses which of their calendars to keep the same as the app's (their
  main one is offered first; or a new one called Casa, found again by `receipt-splitter` in its description).
  The shared list joins the two people's. Events from 60 days ago on are looked at (`planSync`'s `from`);
  older ones are left as they are on both sides. Google's leave comes from a pop-up (`RSSync.calendarToken` in
  sync.js: a second Firebase sign-in kept in memory; scopes `calendar.events`, `calendar.calendarlist.readonly`,
  `calendar.app.created`) and lasts about an hour (kept in `receipt-splitter-gcal-key`); after that, "Sync now"
  (More, or a bar on the Calendar page when changes wait) asks again. While the key is good it syncs 4 s after
  a change, every 5 minutes and when the app comes back; it waits until the shared list has loaded (the hub's
  snapshot listens with includeMetadataChanges, so the server's answer is heard even when nothing changed).
  Each Google event carries `extendedProperties.private` {rs: hub id, rsk: kind, who}; an event made in Google
  only gets these added (PATCH), nothing else of it changes. `receipt-splitter-gcal` keeps the calendar and,
  per hub id, what was last synced ({g, s: `sig`, u: Google's updated}). `planSync` decides: events change on
  either side (newer wins), deleting on either side deletes on the other, an event made in Google comes into
  the app; an invitation organised by someone else always follows Google. `toGoogle` keeps what didn't change
  written Google's way (a repeat the app can't show exactly, a formatted description, time zone, reminders).
  Chores (on their next due day) and documents (on their end date) show in Google as all-day "Chore: ..." /
  "Runs out: ..." and are changed in the app only. A repeating event's single changed days stay in Google. With
  Google connected, the app leaves event reminders to Google (on time, app closed or not). A change Google
  refuses is skipped and the rest still go.
  Owner setup (done once, in Google Cloud for the Firebase project): the Google Calendar API turned on, and the
  three scopes on the OAuth consent screen's Data access. The consent screen is "In production" (no test users;
  Google shows an "unverified app" warning once).
  Price memory (`engines/prices.js`; Prices tool on More, `ui/prices.js`): `priceHistory(entries,skip)` reads every
  saved expense's receipt (`rc.items`), keyed by the item's name without case, accents or extra spaces, with the
  price for one (`unitOf`: price / qty, before savings) and the shop. On the Split page each item says how its
  price moved since the last time ("Up from €0.89 on 3 Dec"; the receipt itself left out). The Prices page lists
  things most bought first, with the latest price, the change since the time before, the cheapest shop and history.
  Shopping lists by aisle (`engines/aisles.js`, `ui/aisles.js`): "Sort by aisle" on a list (`aisles`, a synced note
  field) groups the things to buy in the shop's order (`AISLES`), from a Portuguese and English word list (phrases
  first: "pasta de dentes" is personal care). Each item's aisle button moves it; the list remembers it for both
  phones (`amap`, a synced note field: name → aisle; `setAisle`). No dragging while sorted by aisle.
  Search everything (`engines/search.js`, `ui/find.js`): the search button in the top bar, Ctrl+K, or / when not
  typing. Every word must match (accents ignored, 12,50 = 12.50), in expenses (description, shop, receipt items,
  amount), notes (title, text, items, labels), events, chores, meals (and ingredients), documents (with notes and
  kind) and prices; newest first, six of each kind until "Show all". A result opens where it lives.
  Navigation: on phones the tabs are a bar at the bottom with icons (Home, Expenses, Split, Notes, More); `#mini` and
  the toast sit above it. On wider screens the same five are the tabs at the top.
- **New since you last looked:** `unseen(entries,me,since)` (ledger engine) finds the entries the other
  person added or changed (by `by`, the last one to save it) after `seen.at` (localStorage
  `receipt-splitter-seen`, started at the first run so older history isn't news). Home shows a line,
  the Expenses tab a dot, and each such entry a "New" or "Changed" mark. Leaving the Expenses page, or
  putting the app away while on it, counts as having looked (`markSeen`). Only with a shared list.
- **Shortcuts:** the manifest's `shortcuts` (long press on the app icon): Split a receipt (`#split`), Add
  an expense (`#add`, which the router turns into the form over Home) and See expenses. Their icons are
  in `icons/`. A shortcut can't open the camera: a browser needs a tap first.
- **Start-up speed:** `index.html` preloads (`modulepreload`) every module `js/main.js` imports, and
  windows opened now and then (tour and names, Splitwise import, theme, backup) load when first opened
  through `js/ui/later.js`. `tests/files.test.js` fails if the preload list or `FILES` in `sw.js` misses
  a file, so update both when adding a module.
- **Languages:** chosen in the menu (Language) or on the tour's first screen, else the phone's
  language (Portuguese for any `pt`), else English; saved as `receipt-splitter-lang`. Switching reloads
  the app. The English text is the dictionary key. `index.html` stays in English: `translatePage()`
  translates its text and its placeholder, aria-label, title and alt at start (a `data-t` element is
  translated whole), and `js/theme.js` keeps the page hidden until then in Portuguese, so English never
  flashes. Names from data (categories, ways of splitting, theme names) are translated where shown.
  The stand-in names Me and Partner show as Eu and Parceiro(a). The app's name, Receipt splitter, and
  the manifest (home screen name and shortcuts) stay in English. sync.js translates its messages
  through `RSApp.tr`. `tests/i18n-keys.js` finds every text; run it with node to list what's missing.
- **Wide screens (PC):** filter and label chips wrap onto more lines (a mouse can't scroll a sideways
  strip). Home is two columns that stack on their own (`.hcl`: balance, buttons, this month; `.hcr`:
  notes, latest), so a tall card leaves no gap; on a phone the same order is one column.
- **Windows:** forms and the receipt picture are `<dialog>`s opened with `showModal()`, so they stack
  above each other and the page behind can't scroll (`html:has(dialog[open])`). A toast sits under
  an open dialog and can't be seen: show messages inside the dialog instead.
- **Pages:** Home (balance, Split a receipt and Add expense, this month by category, the four latest),
  Expenses (`#ledger`, search and filters, compact summary tiles, months that fold
  and stay folded, a saved receipt's picture at the top of its expense window), Split receipt
  (`#split`: list of receipts, saved ones folded by default, totals panel, mobile bottom bar with
  "Add to expenses"). Page changes slide with View Transitions, with a fallback when they can't run.
  Anything fixed or sticky (the Split bottom bar `#mini`, the Expenses search bar `.find`) has its own
  `view-transition-name` and slides with its page; going back (leftwards) puts the class `back` on `<html>` for the
  slide, so never style a class called `back` (the tool pages' "‹ More" link is `.backl`); a blur (`backdrop-filter`) is switched off while a
  slide runs, or it leaves a blurred strip over the incoming page.
  The expense window shows a receipt's items first, tucks the ways of splitting behind "Change" when it
  is split by items, and keeps Delete in the "⋯" menu, away from Save.

## Testing

- `npm install` once, then `npm run lint` (ESLint: no undefined or unused names, no writes to imports)
  and `npm test` (engine unit tests in `tests/`, including the Continente sample). Run both before
  committing. Add a test in `tests/` when an engine changes or a receipt reads wrong.

- Serve the folder over http (a service worker doesn't run from `file://`), for example
  `npx serve .` or `python -m http.server 8766`, and open it in the browser pane.
- Clear `localStorage`, `sessionStorage` and the `receipt-splitter-pics` IndexedDB before and after
  tests, and skip the first-run tour by setting `receipt-splitter-tour` in localStorage.
- A background or hidden browser tab pauses animations and View Transitions: bring the tab to the
  front before testing anything that animates or scrolls smoothly.
- Test the receipt readers with real receipts when the owner shares them (never commit those files:
  they contain personal details), and keep the Continente sample receipt in the app reading the same
  (`€40.04`, split `€24.98 / €15.06` with the items assigned as the sample comes).
- Check phone width (375 px) as well as desktop for any layout change.
- For a change to the UI, run an accessibility check (axe-core, WCAG 2.1 AA and 2.2 target size) on
  the pages and windows it touches, in more than one theme and in light and dark.
- Check offline: load once, stop the server, reload; the app and the ledger must still work.
