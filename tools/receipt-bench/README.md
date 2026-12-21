# Receipt bench

How well the app reads photos of Portuguese receipts, measured. Developer tools only: nothing here is
part of the app. Needs `npm install` (for `qrcode`) and Playwright with Chromium.

1. Serve the app: `python3 -m http.server 8766` in the repository.
2. Make receipts: `OUT=bench/syn LEVELS=scan,photo,phone,hard node tools/receipt-bench/gen.cjs 2 7`
   (2 per layout, seed 7). Layouts: Continente, Pingo Doce, Intermarché, Lidl, Mercadona, café, pharmacy,
   petrol station, clothes shop, butcher (each with a real AT QR code), a delivery app's order (Bolt-style) and
   an electricity bill (EDP-style); all invented. `truth.json` says what each one holds.
   Levels: `scan`, `photo`, `phone`, `hard` (paper, ever more damaged), and `light`, `dark` (a phone screenshot
   in light or dark mode, saved as .png). `KINDS=deliv,bill` makes only some layouts.
3. Read them with the app's own reader, once per option set:
   `node tools/receipt-bench/read.cjs bench/r.json k10p6w1600,k20p6w1600,k20p4w1600 bench/syn/*.jpg`
4. Score: `BAD=1 node tools/receipt-bench/score.mjs bench/r.json bench/syn/truth.json k10p6w1600+k20p6w1600+k20p4w1600`

Real photos the owner shares go in a folder outside the repository (they hold personal details), with a
`truth.json` written by hand (`partial: true` for a cropped one: only its total is checked).

`tests/ocr-readings.json` holds readings that come out right, as permanent tests (`tests/ocr.test.js`).
When a change to the reader makes more receipts come out right, refresh it from a new run.

Screenshots (light and dark, all 12 layouts): 72/72 on the set tuned on, and on fresh sets never tuned on
(see CLAUDE.md for the latest). One light and one dark reading of each layout are in `tests/ocr-readings.json`.

Results when the reader was last tuned (fresh set of 80, never tuned on): clean scans 20/20, photos
18/20, phone photos 15/20, very blurred low-resolution photos 1/20. The QR code was read on 57 of 80.
