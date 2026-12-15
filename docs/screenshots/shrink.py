"""Brings an image of this folder under the budget of 300 KB by drawing it in fewer colours: python docs/screenshots/shrink.py <image.png> ...

A map's base is a photograph-like picture that a lossless PNG keeps at well over a megabyte; 64 colours keep its streets, labels and symbols legible.
Needs Pillow (pip install pillow)."""
import os
import sys

from PIL import Image

BUDGET = 300 * 1024

for path in sys.argv[1:]:
    image = Image.open(path).convert('RGB')
    for colours in (256, 128, 64, 48, 32):
        image.quantize(colors=colours, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(path, optimize=True)
        if os.path.getsize(path) <= BUDGET:
            break
    print(f'{os.path.basename(path)}: {colours} colours, {os.path.getsize(path) // 1024} KB')
