# Review: hidden-gift-sheets (2026-12-11)

Reviewer agent, two passes.

## First pass (commit 9efd866): merge after small fixes

- **Moderate:** the Regular cereal-box preset (7.5 × 11 in) printed with no usable trim marks for the side cuts. Family size on legal paper had its top and bottom marks in the printer's no-print zone.
- **Moderate:** the spec had no Outcome section.
- **Moderate:** the upside-down answer flap only reads correctly with long-edge duplex, and only the README said so.
- **Moderate (likely):** "Arial Black" isn't on iPhones, so hidden words would print thinner there.
- **Minor:**
  - A visible band of disturbed pattern where the word sits (inherent; judge on paper).
  - Small print close to the page edge.
  - Small print could overlap the ribbon on short sheets.
  - Slip pages rendered repeatedly.
  - Mixed letter and legal PDFs.
  - Two tests that always passed.
  - No depth clamp in the engine.
- Agreed with the judgment calls: the margin ribbon frame, the flap geometry and the URL-hash share link.

## Fixes (commit 7215b6a)

- Trim marks now run inward along the cut line when the sheet reaches the page edge.
- The page tips and the Preview panel now say to flip on the long edge, and the fold label says "fold this strip up over the front".
- The hidden word's stroke is measured and outlined up to 0.2 em on every device.
- The bottom margin is fixed at 0.75 in.
- The engine clamps depth.
- Slip pages render once.
- The two tests now check something real.
- The spec has an Outcome section.
- The README and page tips now say to print mixed letter and legal sizes separately.

## Second pass (commit 7215b6a): ready to merge

- All four moderate findings are verified fixed. The trim marks were checked by probing pixels on the Regular, Family and Small pages.
- Engine tests pass 5/5, and the browser acceptance checks pass 16/16.
- Policy items are unchanged and correct: the footer notice and its links, the license files, and an image allowlist with no images.
- **Minor:**
  - Three-line small print could touch the ribbon. Fixed afterwards: the small print is now capped at two lines.
  - Outlined letters on an iPhone may come close to touching in "OO". Check this on a phone.

**Not checked by the reviewer:** a real iPhone, printed sheets (tests 1–6, 8, 9 and 14), the Messages round-trip, and GitHub Pages.
