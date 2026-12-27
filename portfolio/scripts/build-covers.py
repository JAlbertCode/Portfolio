#!/usr/bin/env python3
"""
Normalise every cover into one tile system.

The catalogue is 56 pieces of found imagery: partner stream banners, bare
logos on white, screenshots, and a handful of real artwork. Shown raw they
read as 56 other people's brands rather than one body of work, and the
white-background exports glare against a near-black page.

One rule, applied to all of them:

  1. trim the uniform border the source was exported with, so a small mark on
     a big white plate becomes just the mark
  2. fit the whole thing inside a fixed 16:10 tile, never crop it
  3. fill the leftover space from the artwork itself, so every tile is the
     same size on the page whatever shape its source is. A picture sits on a
     blurred copy of itself, a mark on the plate it came with. The leftover
     used to be transparent, which made a wide banner, a square and a tall
     screenshot three different sizes of picture in one row. Nothing here
     depends on the theme, so the tile is right in both
  4. grade it: a little desaturation, and a ceiling on luminance so no tile is
     brighter than the body text sitting next to it

Cropping to fill was the first attempt and it was wrong. The stream banners
are 1.97:1 and carry their titles hard against the left edge, so filling a
1.6:1 tile sliced the first three characters off nine of them.

Sources stay untouched in public/images. This writes public/covers.
"""

from PIL import Image, ImageChops, ImageEnhance, ImageFilter, ImageOps
from pathlib import Path
import json
import sys

# AVIF support is not in every Pillow build. Three covers are .avif, and
# without this they cannot be decoded. Optional: if the plugin is missing the
# run skips those files and keeps any tile already built for them.
try:
    import pillow_avif  # noqa: F401
except ImportError:
    pass

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'public' / 'images'
OUT = ROOT / 'public' / 'covers'
SIZES = ROOT / 'lib' / 'content' / 'cover-sizes.json'

W, H = 1200, 750           # 16:10
PAD = 0.84                 # room around a mark on a plate
PAD_SCREEN = 0.94          # a screen capture on a flat ground needs less
SHORT = 0.16               # a gap up to this share of the picture is mirrored

# Sources smaller than the tile used to be left at native size, because
# Image.thumbnail only ever shrinks. A 480x360 frame then sat at 40% of a
# 1200x750 canvas, and eighteen cards of a small picture centred in a large
# empty rectangle all read as the same empty rectangle. So small sources are
# allowed to grow, by different amounts depending on what they are: a video
# frame carries detail that survives being enlarged, a flat mark does not and
# just turns to mush.
MAX_UPSCALE_DENSE = 3.0
MAX_UPSCALE_FLAT = 1.8
DENSE_COLOURS = 4000       # above this a source is a photograph, not a mark
SATURATION = 0.92
MAX_LUMA = 232             # nothing brighter than --text
PLATE_LUMA = 208           # ceiling for a mark exported onto a white plate
PLATE_SHARE = 0.32         # ... which is any tile this much near-white

# One frame, for all of them: every tile is filled to its edges. Some tiles
# filled and others inset does not read as two treatments, it reads as broken
# cards, so a new cover must go through this script like the rest.
#
# A photograph keeps its saturation. It is still held under the same luminance
# ceiling as everything else, which is the one rule that has to apply to all of
# them or a bright tile outshines the text next to it.
PHOTO_SATURATION = 1.0

# Too small or too empty for any treatment to rescue. These render as a
# typographic tile in the app instead, which is honest and stays sharp.
UNUSABLE = {'mix3d.png'}


def trim(im):
    """Drop a uniform exported border: transparent, white, or a flat colour."""
    rgba = im.convert('RGBA')

    if rgba.getchannel('A').getextrema()[0] < 250:
        box = rgba.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    else:
        rgb = rgba.convert('RGB')
        corner = rgb.getpixel((0, 0))
        # Only trim against a corner that actually repeats around the frame.
        edges = [rgb.getpixel((x, 0)) for x in range(0, rgb.width, 8)]
        edges += [rgb.getpixel((x, rgb.height - 1)) for x in range(0, rgb.width, 8)]
        same = sum(1 for p in edges if max(abs(a - b) for a, b in zip(p, corner)) < 20)
        if same / len(edges) < 0.85:
            return rgba
        flat = Image.new('RGB', rgb.size, corner)
        box = ImageChops.difference(rgb, flat).convert('L').point(
            lambda v: 255 if v > 18 else 0
        ).getbbox()

    if not box:
        return rgba
    w, h = box[2] - box[0], box[3] - box[1]
    # Refuse a trim that would leave almost nothing: that means the detection
    # was wrong, not that the image is empty.
    if w * h < 0.06 * rgba.width * rgba.height:
        return rgba
    return rgba.crop(box)


def is_dense(art):
    """A photograph or a screen capture, rather than a logo on a field."""
    colours = art.convert('RGB').getcolors(maxcolors=DENSE_COLOURS + 1)
    return colours is None or len(colours) > DENSE_COLOURS


def plate_for(im, art):
    """The flat colour a mark sits on, or None for a picture."""
    if art.getchannel('A').getextrema()[0] < 250:
        # A bare mark: dark marks get a light plate, light ones a dark plate.
        small = art.resize((64, 64))
        px = [(sum(p[:3]) / 3, p[3]) for p in small.getdata()]
        weight = sum(a for _, a in px) or 1
        luma = sum(v * a for v, a in px) / weight
        return (236, 236, 236) if luma < 140 else (22, 22, 24)
    if art.size == im.size:
        return None
    return im.convert('RGB').getpixel((0, 0))


def ground(art, plate):
    """What fills the tile behind the artwork."""
    if plate:
        return Image.new('RGBA', (W, H), plate + (255,))
    scale = max(W / art.width, H / art.height) * 1.1
    small = art.convert('RGB').resize(
        (max(1, round(art.width * scale / 8)), max(1, round(art.height * scale / 8))), Image.LANCZOS
    )
    left, top = (small.width - W // 8) // 2, (small.height - H // 8) // 2
    small = small.crop((left, top, left + W // 8, top + H // 8 + 1))
    small = small.filter(ImageFilter.GaussianBlur(5)).resize((W, H), Image.BICUBIC)
    blurred = ImageEnhance.Brightness(small).enhance(0.82)

    # A narrow gap is filled by mirroring the picture's own edge, softened, so
    # there is no visible seam between the picture and its surround.
    rgb = art.convert('RGB')
    x, y = (W - art.width) // 2, (H - art.height) // 2
    if max(x / art.width, y / art.height) <= SHORT:
        mirrored = Image.new('RGB', (W, H))
        for col in (-1, 0, 1):
            for row in (-1, 0, 1):
                part = ImageOps.mirror(rgb) if col else rgb
                part = ImageOps.flip(part) if row else part
                mirrored.paste(part, (x + col * art.width, y + row * art.height))
        blurred = mirrored.filter(ImageFilter.GaussianBlur(9))
    return blurred.convert('RGBA')


def fit(art, pad):
    """Scale to fit inside the tile, growing a small source if it can
    take it. Never crops: the stream banners carry their titles hard against
    the left edge and a fill-crop sliced them."""
    limit_w, limit_h = round(W * pad), round(H * pad)
    scale = min(limit_w / art.width, limit_h / art.height)
    if scale > 1:
        scale = min(scale, MAX_UPSCALE_DENSE if is_dense(art) else MAX_UPSCALE_FLAT)
    size = (max(1, round(art.width * scale)), max(1, round(art.height * scale)))
    return art.resize(size, Image.LANCZOS)


def sharpen(art):
    """One light unsharp pass after the downscale.

    A 5000px photograph reduced to 1128px loses acutance: that is what
    resampling does, and every image pipeline that ships photographs puts it
    back. Without it the photographs in this catalogue read as soft next to
    the screenshots, which are native-resolution captures that were barely
    scaled at all. Marks are left alone; sharpening a logo only crawls its
    edges.
    """
    rgb = ImageEnhance.Sharpness(art.convert('RGB')).enhance(1.0)
    rgb = rgb.filter(ImageFilter.UnsharpMask(radius=1.1, percent=68, threshold=3))
    rgb.putalpha(art.getchannel('A'))
    return rgb


def ceiling_for(art):
    """
    A mark exported onto a white plate needs a lower ceiling than a photograph.

    Half of this catalogue is a logo sitting on white. Left at the normal
    ceiling those tiles are the brightest thing on a near-black page, so the
    eye goes to whichever piece happened to ship with a white background
    rather than to the work. Measured, not guessed: the share of the artwork
    that is already near-white decides.
    """
    small = art.convert('L').resize((64, 64))
    px = list(small.get_flattened_data()) if hasattr(small, 'get_flattened_data') else list(small.getdata())
    share = sum(1 for v in px if v > 235) / len(px)
    return (PLATE_LUMA if share > PLATE_SHARE else MAX_LUMA), share


def grade(im, ceiling, saturation=SATURATION):
    """Grade the colour channels and leave alpha alone."""
    alpha = im.getchannel('A')
    rgb = ImageEnhance.Color(im.convert('RGB')).enhance(saturation)
    lut = [min(i, ceiling) for i in range(256)]
    rgb = rgb.point(lut * 3)
    rgb.putalpha(alpha)
    return rgb


def build(name):
    im = Image.open(SRC / name)
    if im.mode == 'P':
        im = im.convert('RGBA')

    out = OUT / (Path(name).stem + '.webp')
    art = trim(im)
    plate = plate_for(im, art)
    pad = 1 if not plate else PAD_SCREEN if is_dense(art) else PAD
    art = fit(art, pad)
    if is_dense(art):
        art = sharpen(art)

    tile = ground(art, plate)
    tile.paste(art, ((W - art.width) // 2, (H - art.height) // 2), art)

    ceiling, share = ceiling_for(art)
    # A photograph keeps its colour; a mark on a plate is still pulled back a
    # little, because a dozen saturated brand marks in one grid fight.
    saturation = PHOTO_SATURATION if is_dense(art) else SATURATION
    quality = 88 if is_dense(art) else 84
    grade(tile, ceiling, saturation).convert('RGB').save(out, 'WEBP', quality=quality, method=6)
    return art.size, out.stat().st_size, ceiling, share, im.size


def every_cover_named_in_entries():
    """Read the covers straight out of the data, so the two cannot drift."""
    import re
    src = (ROOT / 'lib' / 'content' / 'entries.ts').read_text()
    return sorted(set(re.findall(r"src: '/images/([^']+)'", src)))


if __name__ == '__main__':
    names = sys.argv[1:]
    if names == ['--all']:
        names = every_cover_named_in_entries()
    if not names:
        print('usage: build-covers.py --all | <filename> [<filename> ...]')
        raise SystemExit(1)
    OUT.mkdir(parents=True, exist_ok=True)

    # Merged, not replaced. A file this run could not decode still has a tile
    # and a recorded size from a run that could, and dropping it would leave
    # the detail page guessing the aspect ratio.
    sizes = json.loads(SIZES.read_text()) if SIZES.exists() else {}

    total = 0
    skipped = []
    for n in names:
        if n in UNUSABLE:
            print(f'{n:34s} skipped, renders as a typographic tile')
            continue
        try:
            size, b, ceiling, share, natural = build(n)
        except Exception as e:
            # One unreadable file used to take the whole run down with it,
            # after most of the tiles had already been written and before the
            # size map was saved.
            have = (OUT / (Path(n).stem + '.webp')).exists()
            print(f'{n:34s} SKIPPED  {type(e).__name__}: {e}'
                  f"{'  (keeping the tile already built)' if have else ''}")
            skipped.append(n)
            continue
        sizes[Path(n).stem] = list(natural)
        total += b
        plate = 'plate' if ceiling == PLATE_LUMA else ''
        print(f'{n:34s} {size[0]:4d}x{size[1]:<4d} {b/1024:6.0f} KB  white={share:4.0%} {plate}')
    # The detail page shows the original at its own aspect, so it needs the
    # real dimensions. Reading them at render time would mean shipping an image
    # library to the server for a number that never changes.
    SIZES.write_text(json.dumps(dict(sorted(sizes.items())), indent=2) + '\n')
    built = len(names) - len(skipped)
    print(f'\n{built} of {len(names)} built, {total/1024/1024:.1f} MB, sizes -> {SIZES.name}')

    if skipped:
        print(f'\nSkipped {len(skipped)}: ' + ', '.join(skipped))
        if any(n.lower().endswith('.avif') for n in skipped):
            print('Those are AVIF. This Pillow cannot decode them:')
            print('  pip install pillow-avif-plugin')
            print('Their tiles are already committed, so this is only a problem')
            print('if you replace one of the source files.')
