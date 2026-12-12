# Work Package: Hidden Gift Sheets (3D wrapping-paper reveals)

**Owner:** Michael A. Heroux
**Date:** December 11, 2026
**Target:** `AReflectionOfYou/HiddenGifts` at `~/GitHub/AReflectionOfYou/HiddenGifts` (new repo)

## Goal

Build a small browser tool that makes printable autostereogram ("Magic Eye") sheets. The front of each sheet looks like a piece of festive wrapping paper, so it reads as a wrapped present. When you relax your eyes, a hidden 3D word or shape pops out of the paper and reveals the gift. Mike will use it this Christmas to deliver season memberships and money gifts to his adult children, with each sheet taped to the back of a box of the family's favorite cereal. The tool is general purpose: it offers wrapping paper for Christmas, birthdays and general occasions, so it can be reused for any gift.

## Background

Each Christmas Mike gives his adult children's families gifts such as a zoo membership, a water park membership, a local summer pool pass and money. The kids get separate toys. Until now he has taped a plain list of these gifts to the back of a cereal box. This year the gift list becomes a set of hidden-picture sheets, one gift per sheet, so opening the gift becomes a small "oh!" moment for the parents.

How an autostereogram works, for this build: a texture tile repeats across the page. Where the hidden shape should stand out, the horizontal spacing between copies is shifted slightly. When the viewer's eyes relax so the lines of sight are nearly parallel, the brain reads those spacing changes as depth. Use the standard constraint-based algorithm (for example Thimbleby, Inglis and Witten, 1994, "Displaying 3D Images: Algorithms for Single-Image Random-Dot Stereograms") with a texture tile instead of random dots, plus hidden-surface removal so edges don't ghost.

Rules of thumb from the design conversation:

- It shows depth, not detail. Bold shapes, clean edges, a few depth levels.
- Big chunky text works best: short words (ZOO, POOL, SPLASH) in a heavy sans-serif font, all at one height. Thin fonts, serifs and long phrases fail.
- Keep the depth range shallow. Big jumps cause tearing and ghost echoes.
- Busy, irregular textures fuse more easily than very regular ones.
- The pattern repeat should be about 1 inch wide on the printed page.
- A plain border margin around the field helps people lock on.
- Some adults simply cannot see these, so every sheet needs an easy way to find the answer.

## Decisions already made

- **Front looks like wrapping paper.** The repeating texture is a festive wrapping-paper design (for example candy-cane stripes, snowflakes, holly, plaid, stars), so the front of the sheet reads as a wrapped present before anyone sees the 3D. Rejected: random dots or abstract noise, because they look like a puzzle, not a gift.
- **Ribbon and bow stay outside the 3D field, or are part of the depth.** A ribbon or bow drawn flat on top of the pattern breaks the stereo effect where it sits. So the ribbon and bow go in the frame or margin around the field, or are built into the depth map as a raised shape that is textured like the rest. Claude Code may pick whichever looks better in testing.
- **One gift per sheet.** Each sheet hides one word or one bold shape (for example ZOO, POOL, SPLASH, "$", an elephant, a wave). Rejected: listing all gifts on one sheet, because several words at once fuse poorly and spoil the surprise.
- **To and From on the front, as a gift tag.** Each sheet has a "To:" and "From:" that are part of the wrapped-gift look, drawn as a gift tag hanging from the bow in the margin, outside the 3D field. To and From are printed in normal, plainly readable text at a comfortable size, not hidden in the 3D. Only the gift itself is hidden. Both fields are entered in the pop-up.
- **Plain-text answer in small print on the front.** The full message (for example "To the Smith family: a year of zoo visits. From Grandpa Mike") is printed in small plain text in the bottom corner of the front, in the margin outside the 3D field. Someone who can't see the 3D can look closely there and read it. It should be small enough not to spoil the surprise at a glance.
- **Back side holds the answer and instructions.** The front is all wrapping paper. The back (printed double-sided, or as a separate page) has short "how to see it" instructions and the answer: the gift written out plainly, plus a silhouette of the hidden shape. It is printed so it can be folded over as a "peek here if you're stuck" flap.
- **Printing.** Output is print-ready at 300 dpi, so the 1-inch repeat comes out right when printed at 100% ("Actual size", not "Fit to page"). The instructions on screen remind Mike of this. Color and black-and-white textures both work.
- **Static web app, no server.** Everything runs in the browser (HTML, CSS, JavaScript, canvas), hosted on GitHub Pages. Nothing is uploaded anywhere.
- **Home is A Reflection of You.** Mike confirmed the tool belongs in the AReflectionOfYou org.
- **Step-by-step pop-up with several panels.** "Add a gift" opens a pop-up that walks through one panel at a time, with Back and Next buttons on every panel so Mike can move forward and backward freely without losing what he entered:
  1. **Occasion:** pick the kind of event (Christmas, Birthday, General).
  2. **Wrapping paper:** a grid of thumbnail swatches of the papers for that occasion, big enough to get a real sense of each pattern. Tapping a thumbnail fills the whole app window with that paper, so Mike sees it at full size. From the full view he can choose it ("Use this paper") or go back to the thumbnails.
  3. **Gift:** type the hidden word or pick a shape; type To and From; check or edit the small-print message.
  4. **Size:** the size selector.
  5. **Preview:** front and back of the finished sheet, then Add.
  Rejected: one crowded screen with all choices at once, because there isn't room to see what each paper looks like.
- **Wrapping papers by occasion.** Several papers per occasion:
  - **Christmas:** a variety, including religious ones (for example star of Bethlehem, doves, simple manger and star silhouettes, "Joy to the World" or "Gloria" lettering), fun ones (snowmen, candy canes, ornaments, plaid) and ones that say "Happy Holidays" or "Merry Christmas".
  - **Birthday:** balloons, confetti, cake and candles, "Happy Birthday" lettering.
  - **General:** a few with no particular occasion (polka dots, stripes, stars, geometric).
  Lettering in a paper is fine as long as the pattern stays busy enough to fuse. No figures that look like real people (policy 3).
- **Audience is adults.** The parents open these, so no kid mode is needed.
- Standing policies in CLAUDE.md apply. In particular, no photos or likenesses of real people anywhere (policy 3): textures and shapes are drawn or generated, not photos. The app is not a personal-media app; it collects no photos, video or voices.

## Deliverables

1. **New repo** `AReflectionOfYou/HiddenGifts` with `LICENSE` (MIT), `LICENSE-CONTENT` (CC BY 4.0), a README, and this spec in `docs/specs/`.
2. **Stereogram engine** (`src/stereogram.js`): takes a depth map and a texture tile and returns a canvas image, with hidden-surface removal, a settable repeat width in inches, a settable depth range (shallow by default), and a plain border margin.
3. **Depth-map makers** (`src/depth.js`):
   - Text: a short word or phrase in a heavy sans-serif font, all at one raised height, slightly smoothed at the edges. Limits: strokes at least about 1/4 inch thick and letters at least about 1 inch wide when printed, which works out to roughly 5 to 7 letters per line and at most two lines (about a dozen letters in all). Fit the text to the chosen size automatically.
   - **Text-length check**: as Mike types, the Gift panel warns in plain words when the text is too long or would print too thin to come through at the chosen size, and suggests shortening it or using two lines.
   - Shapes: a small built-in set of bold silhouettes drawn as SVG paths, at least gift box, dollar sign, elephant, wave, sun, snowflake, heart, star.
   - **3D Santa head** (Christmas, especially with the playful papers): a smooth sculpted relief rather than a flat silhouette, so it rounds out of the page like a carved ornament. Use a side (profile) or three-quarter view, which reads far better than front-on: a big round nose, a full rounded beard as one smooth mass, a cheek, and a floppy hat with a pompom. Keep the depth smooth and shallow, with no fine detail (no individual curls or eyebrow hairs), since stereograms show shape, not detail. Expect it to read as a friendly carved Santa, not a detailed portrait. Build it in code (for example from blended ellipsoids or a hand-tuned height field), not from any photo or existing artwork.
   - **Sculpted 3D shapes by occasion**, built the same way as the Santa head (smooth, rounded, shallow relief, chunky, no fine detail, made in code):
     - **Christmas:** Santa head; snowman (three stacked spheres, front view is fine, with a carrot nose poking out and a top hat; skip small coal buttons and scarf texture); Christmas tree in stacked tiers; bell; candle with flame; star of Bethlehem (suits the religious papers).
     - **Birthday:** cake with tiers and chunky candles; a cluster of balloons at different depths; big numbers (Mike types one to three digits, such as 40, in a heavy font).
     - **General:** wrapped present box with a bow; big rounded heart; star; smiling sun; rounded flower; "THANK YOU" in bold letters (made with the text maker).
   - In the Gift panel, the shapes are shown as thumbnails, with the current occasion's shapes first and all the others still available.
   - **Shape plus a word**: an option to put any shape on one side of the field and the short gift word on the other, both popping out (for example Santa plus ZOO, or a cake plus POOL). Keep them well apart so each fuses cleanly.
4. **Wrapping-paper textures** (`src/textures.js`), grouped by occasion as decided above: at least eight Christmas papers (religious, fun and "Happy Holidays"/"Merry Christmas" kinds), at least four Birthday papers and at least three General papers. Each is a seamless tile, busy enough to fuse well, created in code (no photos or downloaded clip art), with a thumbnail for the picker. Adding a new occasion or paper later should mean adding one entry to a list.
5. **Wrapped-gift framing**: a ribbon and bow treatment so the front reads as a wrapped present, following the ribbon decision above, plus a gift tag in the margin showing To and From.
6. **Small-print message on the front**: the full message in small plain text in the bottom corner of the front margin, built from the To, From and gift text, and editable in the pop-up.
7. **Back page**: "How to see it" (three or four plain steps), the answer in large plain text, a silhouette of the hidden shape, To and From, and a small copyright notice per policy 1.
8. **Builder page** (`index.html`): an "Add a gift" button opens the step-by-step pop-up described above (Occasion, Wrapping paper, Gift, Size, Preview, with Back and Next on every panel). After Add, the sheet appears in a list with a preview of front and back. Build several sheets in one session (one per gift) and download them together. The copyright notice sits small at the bottom of the main screen.
9. **Output formats**:
   - A print-ready PDF, US Letter, front and back on alternating pages for double-sided printing, at 300 dpi.
   - A **size selector** in the pop-up, because cereal boxes vary. Choices: Full letter sheet; a few cereal-box presets (for example Small about 6.5 × 9.5 in, Regular about 7.5 × 11 in, Family about 8 × 12 in); and Custom, where Mike types width and height in inches. For any size smaller than the paper, the sheet prints centered with light trim marks so it can be cut to fit the back of the box. Sizes larger than letter print on legal paper (8.5 × 14) if it fits, otherwise the selector says so.
   - The pattern repeat stays about 1 inch at every size; only the field gets bigger or smaller. The ribbon, bow, gift tag and small-print message scale to fit the chosen size.
   - A PNG download of the front alone.
10. **Batch mode**: a quick table view where Mike can set up several sheets at once, one row per family or gift (To, From, gift text or shape, paper, size), then preview and print them all together, without going through the panels for each one. Rows can be added, copied and deleted.
11. **Save, reuse and share** (no account of any kind needed, and nothing goes to a server):
   - **The set file** is a small JSON "recipe", not images: a format version, and for each sheet the occasion, wrapping paper, hidden word or shape (and shape-plus-word layout), To, From, small-print message, size, mystery-mode setting and a random seed, so the pattern comes out identical when reprinted. It is a few kilobytes, readable and hand-editable. Use the file extension `.giftset.json`.
   - **Browser memory**: the app remembers the last set automatically in that browser. The README notes that this is tied to that one browser and is lost if browsing data is cleared.
   - **Save to file / Open file**: buttons that download the set file to any normal folder and load it back later.
   - **Share**: a button that uses the device's built-in share menu (Messages, email, AirDrop and so on) to send either the set file or a ready-to-print PDF, Mike's choice. Where the share menu isn't available (some desktop browsers), fall back to downloading the file. Opening a received set file in the web app lets the other person preview, tweak or print, so it is also a way to share a design.
   - **Share as link**: for a set of one or two sheets, an option to pack the settings into a link that opens the app with everything filled in. For larger sets, explain that the file is the better way.
   - Next to Share, a one-line reminder that the set file and link spell out every gift in plain text, so they are for a helper, not for the person getting the gift. A PDF shared in mystery mode doesn't give the gift away on the front, but its back still does.
12. **On-screen viewing guide**: the preview shows two small dots above the image, spaced one pattern repeat apart. When the viewer's eyes are set right, the two dots look like three, which tells beginners they're close. A short "how to see it" note sits next to it. The dots can optionally be printed on the sheet too (in the margin, off by default).
13. **Mystery mode**: a switch that leaves the small-print answer off the front for people who like the challenge. The answer then goes on the back only, or on a separate small answer slip printed at the end of the set.
14. **Printing tips**: no paper-type setting in the app. On the print step and in the README, tell the user in one or two lines: use plain white paper; heavier white card stock or matte photo paper is optional and looks nicer and holds up better taped to a box; and always print at 100% ("Actual size"), never "Fit to page".
15. **README**: what the tool is, how to use it, the printing tips, and tips for viewing.

## Acceptance tests

1. Open the builder on GitHub Pages, click "Add a gift", pick Christmas, tap the candy-cane thumbnail and see it fill the app window, go back to the thumbnails, tap it again and choose it, type ZOO, fill in To and From, pick a size, and download the PDF. Along the way, go Back a step and then Next again; nothing entered is lost. Print it at 100% on letter paper. The front looks like a wrapped present with a ribbon, bow and gift tag showing To and From, and at a glance nothing gives away the word. (Deliverables 4, 5, 8, 9)
2. Look closely at the bottom corner of the printed front. The full message is there in small plain text and is readable. (Deliverable 6)
3. Look at the printed front with relaxed, parallel eyes. ZOO stands out clearly in 3D, with no tearing or ghost echoes at the letter edges. The gift tag and small print don't interfere. (Deliverables 2, 3)
4. Repeat test 3 with the elephant shape and with SPLASH on a different wrapping paper. Both come through. (Deliverables 3, 4)
5. Measure the printed pattern repeat with a ruler. It is about 1 inch. (Deliverable 9)
6. Print double-sided. The back shows the how-to steps, the answer, the silhouette and To/From, and lines up with the front. (Deliverable 7)
7. Make four sheets in one session (ZOO, POOL, SPLASH, "$") and download them as one PDF. Each gift is on its own front and back. (Deliverable 8)
8. Measure the back of one of the cereal boxes, choose Custom in the size selector, type those measurements, and print. Trim marks appear, the cut sheet fits the box, and the pattern repeat still measures about 1 inch. Try one preset size too. (Deliverable 9)
9. Make one sheet with the Santa head alone and one with Santa plus ZOO, on a playful Christmas paper. Print both. Santa's head clearly rounds out of the page (nose, beard and hat recognizable), and in the combined sheet both Santa and ZOO fuse. Then print one sheet each for the snowman, birthday cake, balloons, the number 40 and the flower; each is recognizable in 3D. (Deliverable 3)
10. Pick Birthday, then General. Each shows its own set of thumbnails, and a sheet made from each fuses in 3D. (Deliverable 4)
11. In the Gift panel, type a long phrase such as MERRY CHRISTMAS EVERYONE. A plain warning appears suggesting a shorter text or two lines. (Deliverable 3)
12. In batch mode, set up four rows (four families, different gifts and papers), preview, and print them all in one go. (Deliverable 10)
13. Save the set to a file, close the browser, reopen the builder, open the file, change one gift, and print. Everything else is as it was, and an unchanged sheet prints with the identical pattern. (Deliverable 11)
13a. On an iPhone, tap Share and send the set file to yourself in Messages. Open it on the Mac in the web app; the same set appears. Then share a one-sheet set as a link and open the link; the sheet is filled in. (Deliverable 11)
14. On screen, look at the two guide dots and relax your eyes until they look like three; the hidden word appears. (Deliverable 12)
15. Turn on mystery mode and print. The front has no small-print answer, and the answer is on the back or an answer slip. (Deliverable 13)
16. On the print step, the white paper / optional card stock / print at 100% tip is shown. (Deliverable 14)
17. With the browser's network turned off after the page has loaded, the builder still makes and downloads sheets. (Static, no server)

## Out of scope

- Photos of any kind, including photo-based depth maps (portrait-mode faces were discussed, but not for this tool).
- Using your own photo as the wrapping-paper texture (for example the family dog or their house). Mike likes the idea for a later version; it would need its own spec covering how photos are handled.
- A paper-type or paper-color setting. White paper is assumed; the app just gives the printing tip.
- Animated, on-screen or video stereograms.
- Accounts, saving to a server, or sharing links.
- Kid-friendly mode.
- Occasions beyond Christmas, Birthday and General (for example baptism) for now; the list should make them easy to add later.
- Printing services or ordering prints.

## Assumptions and open questions

- **Assumption:** the repo name `HiddenGifts`. Mike confirmed the org but not the name; rename freely before starting.
- **Assumption:** the preset cereal-box sizes are rough guesses. Mike will measure his actual boxes; Custom covers anything the presets miss.
- **Assumption:** the default depth is shallow (about 1/10 of the repeat width) and the border margin is about 3/4 inch.
- **Ask Mike before deciding:** if the Santa head doesn't come through well in the profile view, show Mike the profile and three-quarter versions side by side rather than picking one.
- **Ask Mike before deciding:** if a ribbon or bow treatment noticeably hurts how well the hidden word fuses, show Mike both versions (with and without) rather than choosing for him.

## Done checklist

- [x] All acceptance tests pass (say which were run and how). Tests needing a printer or human eyes (1–10, 12, 14, 15) are listed for Mike to run.
- [x] README updated for anything a user or maintainer needs to know.
- [x] Nothing committed that breaks a standing policy.
- [x] Any git steps for Mike given as GitHub Desktop actions.
- [x] Outcome section added at the bottom of this spec.
- [x] Reviewer run on the branch; anything serious fixed and the reviewer run once more; its final report saved in `docs/reviews/` and its verdict given to Mike.
- [x] A sample set of four sheets (ZOO, POOL, SPLASH, "$") saved in `samples/` for Mike to print and try.

## Outcome

*Added 2026-12-11 by Claude Code, on branch `hidden-gift-sheets`.*

**Built:** all 15 deliverables, in the new local repo `HiddenGifts` (not yet published to GitHub). Static app with no build step, libraries or CDNs: `index.html`, `styles.css`, and `src/` (`stereogram.js`, `depth.js`, `textures.js`, `sheet.js`, `pdf.js`, `app.js`). There are 22 papers (13 Christmas, 5 Birthday, 4 General), 8 flat silhouettes, 13 sculpted shapes, a big number and THANK YOU. Samples are in `samples/`.

**Judgment calls:**
- **Ribbon and bow:** drawn in the margin as a ribbon frame around the 3D field, with the bow on the top band and the gift tag hanging from it in the top margin. None of it touches the depth map, so it can't hurt fusion. The "ask Mike" condition (the ribbon hurting fusion) therefore didn't arise.
- **The back's answer flap:** the bottom 40% of the back sits below a dashed fold line and is printed upside down, so it reads the right way up when folded over the front. This only works with double-sided printing that flips on the long edge, which the app and the README say. If you'd rather have it upright, it's one rotation in `renderBack` in `src/sheet.js`.
- **Share as link:** built, because deliverable 11 and test 13a ask for it. The "Out of scope: sharing links" line was read as server-hosted links. The link packs the settings into the URL itself; no server is involved.
- **Papers with long straight edges:** diagonal candy-cane stripes, a crisp plaid and a triangle mosaic let the hidden word show through at a glance, as a sheared band. So the candy-cane paper is candy canes rather than stripes, the plaid's upright bands have soft edges, the stripes are made of short dashes, and "geometric" is scattered shapes. A band of disturbed pattern where the word sits is still visible on close inspection; that's inherent to texture stereograms.
- **Fonts:** "Arial Black" isn't on iPhones. Rather than bundle a font, the app measures how thick the device's heavy font is and outlines thinner fonts up to the same stroke weight. A set reprinted on a different device keeps the same paper pattern (seeded), but the letter shapes can differ slightly with the fonts.
- **Santa:** a profile view (nose to the left, big beard, floppy hat with a pompom). It reads clearly as a shaded relief, but whether it fuses well on paper needs Mike's eyes (test 9). If it doesn't, the spec says to show Mike profile and three-quarter versions side by side.

**Tests run:**
- `node tests/engine.test.mjs`: 5 of 5 pass. They check separation geometry, flat repeat, the raised-block repeat, that every visible constraint holds, and that the texture is continuous.
- `tests/browser-acceptance.mjs` in headless Chromium: 16 of 16 checks pass, covering acceptance tests 7, 10, 11, 12, 13, the link half of 13a, 15 and 17.
- Test 1's flow (pop-up, full-window paper, Back and Next keep entries, PDF download) was scripted and passes. PDFs were checked with `pdfinfo` and `pdfimages`: US Letter pages, 300 ppi images, fronts and backs alternating, answer slips at the end.
- A phone-width (390 px) walkthrough shows no sideways overflow.

**For Mike to run (need a printer, eyes or an iPhone):** 1–6, 8, 9 and 14, the Messages half of 13a, and a look at the sheets on an iPhone.

**Review:** reviewer verdict "merge after small fixes". Fixed: trim marks for sheets that run to the page edge (Regular and Family), long-edge duplex guidance in the app, the fold label, the iPhone font weight, a depth clamp in the engine, two tests that always passed, and repeated slip rendering. The report is in `docs/reviews/2026-12-11-hidden-gift-sheets.md`. Final verdict: ready to merge.

**Later change (2026-12-11, at Mike's request):** hidden text may run to four lines instead of two. The limit is now set by the sheet size: every letter must still print about 1 inch wide with strokes about 1/4 inch thick (the check allows a little under: 0.9 in and 0.24 in). Four is a hard cap. To make room, the flat border inside the 3D field shrank from about 0.9 in to 0.6 in at the sides, and text gets 94% of the height instead of 80%. Half a repeat at the sides is the minimum the stereogram needs. On a letter sheet, four lines of 3–4 letter words fit, and SPLASH alone no longer warns.

**Later change (2026-12-11, at Mike's request):** the pop-up order is now Occasion, Wrapping paper, **Size**, **Gift**, Preview. Size comes before Gift because the sheet size decides how much text fits. The Gift panel opens with a line such as "Full letter sheet (8.5 × 11 in): room for about 6 letters on a line, and up to 4 lines of 4-letter words", worked out with the same check that drives the warnings. Editing an existing sheet still opens at the Gift panel.
