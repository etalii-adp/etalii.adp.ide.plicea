# Image

A viewer and an editor for a picture of your project: a PNG, JPEG, BMP or GIF file, which is cropped, turned and adjusted, and drawn on with rectangles, ellipses, arrows, pen lines and texts.

![A substation with a rusty transformer framed in red and an oil stain pointed out in blue](image.png)

## What you can do

- Add a picture from your computer by choosing or dropping it, show one the project has already, or right-click a picture in the File System view and choose Add as Image.
- Move around in it and zoom, as on every canvas. An animated GIF plays until you change the picture.
- Crop it, turn it, mirror it, and change its brightness, contrast and saturation, or make it greyscale, sepia or a negative.
- Draw on it: point something out with a frame, an arrow or a text, or cover something with a filled rectangle. Everything you draw stays an object of its own, which you move, scale, turn, recolour and remove later.
- Save the result as a new PNG, JPEG, BMP or GIF file with Save Image As.
- Ask the agent to crop, turn or adjust it, or to draw on it.
- Draw on it together with others while you share it.

## How it is kept

One `.image.json` file, which names the picture file and holds what you did to it. The picture file itself is never changed, so every step can be taken back, also weeks later. Save Image As adds a new file beside the document and leaves the original where it is.

A GIF file is saved as a still picture in at most 256 colours. A JPEG or BMP file keeps nothing transparent: that is white in it. The agent does not see the picture; it knows its format and its size, and it cannot save the image as a file. Someone you share the image with sees what is drawn, on a white sheet, since the picture file stays with you.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
