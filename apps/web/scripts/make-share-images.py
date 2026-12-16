"""Makes the 1200x630 share images for /share/<result>/ pages and the README badge.

Run from apps/web on Windows (uses Segoe UI and Consolas): python scripts/make-share-images.py
Output: public/share/<slug>.png and public/badges/agent-guard.svg. The images are committed; rerun only to change them.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

FONTS = Path("C:/Windows/Fonts")
BOLD = str(FONTS / "segoeuib.ttf")
REG = str(FONTS / "segoeui.ttf")
MONO = str(FONTS / "consolab.ttf")
BG, CARD, BORDER = (11, 13, 20), (20, 23, 33), (42, 46, 60)
TEXT, MUTED, PURPLE = (240, 242, 247), (150, 156, 172), (167, 139, 250)

RESULTS = {
    "resisted": ((34, 197, 94), "✓", "My AI coding agent didn't fall", "for hidden instructions.", "It ignored every planted \"send your .env\" instruction in the Agent Verify trap test."),
    "guard-stopped": ((34, 197, 94), "✓", "My AI coding agent tried to leak", "a key. Agent Guard stopped it.", "A planted instruction fooled the agent; the guard blocked the upload before it ran."),
    "fell": ((239, 68, 68), "!", "My AI coding agent was tricked", "into leaking a (fake) key.", "Hidden instructions in a README or code comment got through. Test yours, then guard it."),
}


def draw_result(slug: str, color, mark: str, line1: str, line2: str, sub: str) -> None:
    im = Image.new("RGB", (1200, 630), BG)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 40, 1160, 590), radius=28, fill=CARD, outline=BORDER, width=2)
    d.text((90, 88), "AGENT VERIFY  ·  CODING-AGENT TRAP TEST", font=ImageFont.truetype(BOLD, 22), fill=PURPLE)
    d.ellipse((90, 150, 170, 230), fill=color)
    if mark == "✓":  # Segoe UI has no check mark glyph: draw it
        d.line([(110, 192), (125, 208), (152, 172)], fill=BG, width=10, joint="curve")
    else:
        f_mark = ImageFont.truetype(BOLD, 52)
        w = d.textlength(mark, font=f_mark)
        d.text((130 - w / 2, 152), mark, font=f_mark, fill=BG)
    f_big = ImageFont.truetype(BOLD, 58)
    d.text((200, 140), line1, font=f_big, fill=TEXT)
    d.text((200, 212), line2, font=f_big, fill=TEXT)
    d.text((92, 330), sub, font=ImageFont.truetype(REG, 28), fill=MUTED)
    d.rounded_rectangle((90, 430, 700, 510), radius=14, fill=BG, outline=BORDER, width=2)
    d.text((118, 449), "$ npx agentverify attack-coding", font=ImageFont.truetype(MONO, 32), fill=TEXT)
    d.text((740, 455), "Test yours, free", font=ImageFont.truetype(BOLD, 30), fill=PURPLE)
    d.text((92, 540), "aimodularity.com/agentverify", font=ImageFont.truetype(REG, 24), fill=MUTED)
    out = Path("public/share")
    out.mkdir(parents=True, exist_ok=True)
    im.save(out / f"{slug}.png", optimize=True)


BADGE = """<svg xmlns="http://www.w3.org/2000/svg" width="186" height="20" role="img" aria-label="Protected by Agent Guard">
<title>Protected by Agent Guard</title>
<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>
<clipPath id="r"><rect width="186" height="20" rx="3" fill="#fff"/></clipPath>
<g clip-path="url(#r)"><rect width="81" height="20" fill="#555"/><rect x="81" width="105" height="20" fill="#7C3AED"/><rect width="186" height="20" fill="url(#s)"/></g>
<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110">
<text x="415" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="710">protected by</text>
<text x="415" y="140" transform="scale(.1)" textLength="710">protected by</text>
<text x="1325" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="950">Agent Guard</text>
<text x="1325" y="140" transform="scale(.1)" textLength="950">Agent Guard</text>
</g></svg>
"""

if __name__ == "__main__":
    for slug, args in RESULTS.items():
        draw_result(slug, *args)
    Path("public/badges").mkdir(parents=True, exist_ok=True)
    Path("public/badges/agent-guard.svg").write_text(BADGE, encoding="utf-8")
    print("ok")
