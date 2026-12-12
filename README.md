# Hidden Gift Sheets

Make printable "Magic Eye" gift sheets. The front of each sheet looks like a piece of festive wrapping paper with a ribbon, a bow and a gift tag. Relax your eyes and a hidden 3D word or shape rises out of the paper and gives the gift away: ZOO, POOL, SPLASH, a dollar sign, Santa, a birthday cake.

It's built for slipping a gift into something ordinary, like a sheet taped to the back of a cereal box, so opening it becomes a small "oh!" moment. There's wrapping paper for Christmas, birthdays and general occasions.

**Use it:** <https://areflectionofyou.github.io/HiddenGifts/>

Everything runs in your browser. Nothing is uploaded, there are no accounts, and once the page has loaded it works with the network off.

## Making sheets

1. Click **Add a gift**. A step-by-step pop-up walks through five panels; **Back** and **Next** never lose what you've typed.
   1. **Occasion:** Christmas, Birthday or General.
   2. **Wrapping paper:** tap a swatch to see it filling the window, then **Use this paper** (or go back and pick another).
   3. **Size:** a full letter sheet, a cereal-box size, or **Custom** (measure the back of the box). Smaller sheets print centered with light trim marks for cutting. Sheets taller than letter print on legal paper. Size comes before the gift because it decides how much text fits.
   4. **Gift:** a hidden word, a shape, or a shape and a word. The panel says how many letters and lines fit at the chosen size. Type **To** and **From** for the gift tag. The small-print answer for the front is filled in for you; edit it to say more ("a year of zoo visits"). Optional: **mystery mode** and **black-and-white paper**.
   5. **Preview:** front and back. Try to see it on screen using the two dots above the picture.
2. Make one sheet per gift. Each appears in the list with a front and back preview, and **Edit**, **Copy**, **Delete**, **Front as PNG** and **PDF of this sheet** buttons.
3. Click **Download PDF of all sheets** and print it double-sided.

**Batch mode** is a table for setting up several sheets at once, one row per family or gift (To, From, word, shape, paper, size, mystery). Rows can be added, copied and deleted, then previewed or printed together.

### What hides well

- Short, chunky words: about 5 to 7 letters a line. Press Enter for a new line. A big sheet fits up to four lines of short words; a small one fits fewer. Every letter has to print about an inch wide with strokes about a quarter inch thick, and the app warns you when text is too long or would print too thin at the chosen size.
- Bold shapes. Stereograms show shape, not detail.
- One gift per sheet. Several words at once fuse poorly and spoil the surprise.

## Printing tips

- Use plain white paper. Heavier white card stock or matte photo paper is optional; it looks nicer and holds up better taped to a box.
- Always print at **100% ("Actual size")**, never "Fit to page". The pattern is drawn to repeat every inch, and scaling it makes the 3D harder to see.
- Print **double-sided** (flip on the long edge) so each sheet's back has the how-to steps and the answer. The PDF alternates front and back pages.
- The answer on the back sits on a strip below a dashed line, printed upside down. Fold that strip up over the front to peek.

## Seeing the hidden picture

1. Hold the sheet right up to your nose. It will look blurry.
2. Relax your eyes and look "through" the paper, as if at something far away.
3. Slowly move the sheet away without refocusing. When the paper starts to look deep, hold still and the gift floats up.

The two guide dots (on screen, and optionally printed below the picture) are one pattern repeat apart. When your eyes are set right, the two dots look like three. Some adults simply can't see stereograms, so every sheet also has the answer in small print in the bottom corner (unless mystery mode is on) and on the back.

**Mystery mode** leaves the small print off the front. The answer then goes on the back only, or on a separate answer slip printed at the end of the set.

## Saving, reusing and sharing

- **Browser memory:** the app remembers your last set automatically, but only in that browser on that device, and the set is lost if you clear browsing data. Use **Save to file** to keep it.
- **Save to file / Open file:** a set file (`.giftset.json`) is a small, readable "recipe" of settings, not images. Each sheet keeps its own random seed, so reprinting gives exactly the same pattern.
- **Share…** uses your device's share menu (Messages, email, AirDrop) to send either the set file or a ready-to-print PDF. Where there's no share menu, the file downloads instead.
- **Share as a link** packs one or two sheets into a link that opens the app with everything filled in. For bigger sets, send the file.

The set file and the link spell out every gift in plain words: send them to a helper, not to the person getting the gift. A PDF in mystery mode doesn't give the gift away on the front, but its back still does.

### The set file format

```json
{
  "format": "hidden-gifts-set",
  "version": 1,
  "sheets": [
    {
      "occasion": "christmas",
      "paper": "snowflakes",
      "gift": { "mode": "text", "text": "ZOO", "shape": "santa", "number": "40" },
      "to": "the Smith family",
      "from": "Grandpa Mike",
      "message": "",
      "messageAuto": true,
      "size": { "preset": "letter" },
      "mystery": { "on": false, "where": "back" },
      "bw": false,
      "guideDots": false,
      "seed": 101
    }
  ]
}
```

`gift.mode` is `text`, `shape` or `both`. `size.preset` is `letter`, `small`, `regular`, `family` or `custom` (then add `w` and `h` in inches). `mystery.where` is `back` or `slip`. If `messageAuto` is false, `message` is the small print. Shape and paper ids are listed in `src/depth.js` and `src/textures.js`.

## Samples

`samples/` has a set of four sheets (ZOO, POOL, SPLASH and "$") as a print-ready PDF and as a set file, and `shapes-to-try.giftset.json` with Santa, Santa plus ZOO, the snowman, cake, balloons, the number 40, the flower and the elephant. Open a set file in the app to preview or print it.

## For maintainers

Plain HTML, CSS and JavaScript modules, with no build step, libraries or CDNs. GitHub Pages serves the repo as-is (`.nojekyll`).

| File | What it does |
|---|---|
| `index.html`, `styles.css`, `src/app.js` | The builder page: sheet list, pop-up, batch mode, files, sharing |
| `src/stereogram.js` | The engine: depth map + texture tile → stereogram, with hidden-surface removal (Thimbleby, Inglis and Witten, 1994) |
| `src/depth.js` | Depth maps: text, flat SVG-path silhouettes, sculpted shapes (blended ellipsoids and "inflated" outlines) |
| `src/textures.js` | The wrapping papers, drawn in code as seamless one-inch tiles, grouped by occasion |
| `src/sheet.js` | Sheet layout: ribbon frame, bow, gift tag, small print, back page, trim marks, answer slips |
| `src/pdf.js` | A tiny PDF writer (one 300 dpi JPEG per page) |

- **Add a wrapping paper:** add one entry to `PAPERS` in `src/textures.js` with an `occasion`. Keep it busy and irregular, with no long straight edges and nothing that repeats more often than once per tile sideways, or the hidden picture shows through.
- **Add an occasion:** add one entry to `OCCASIONS` in `src/textures.js`, then give some papers and shapes that occasion id.
- **Add a shape:** add one entry to `SHAPES` in `src/depth.js`.
- **Defaults:** the pattern repeats every 1 inch, the depth range is 1/10 of that, and the plain border is about 3/4 inch (`src/sheet.js`).

### Tests

- `node tests/engine.test.mjs`: engine checks; needs Node only.
- `tests/browser-acceptance.mjs`: drives the builder in a headless browser (Playwright) through the batch, save/open, link, mystery and offline checks. See the comment at the top of the file for how to run it.
- `tests/render.html`, `tests/gallery.html` and `tests/shapes.html`: developer pages for looking at one sheet, every paper with a hidden word, and every shape as a relief. Serve the folder (for example `python3 -m http.server`) and open them.

The spec for this tool is in `docs/specs/`, and review reports are in `docs/reviews/`.

## License

Code is under the [MIT License](LICENSE). Documents, written content and visual designs (including the wrapping papers and shapes) are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE-CONTENT](LICENSE-CONTENT). © 2026 Michael A. Heroux.

## Image policy

No photos or likenesses of any real person, living or dead, appear in this repo or on anything made with it. Every texture and shape is drawn in code. The app collects no photos, video or voices.
