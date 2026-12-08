# Brings a picture down to 640 pixels on its long side and saves it as a JPEG. Needs Pillow (pip install pillow).
# Prints the width and height of the result. Exits with 3 when the picture is too small or too thin to show, and with 4 when the file is not a picture.
import sys

from PIL import Image, ImageOps

source, target = sys.argv[1], sys.argv[2]
try:
    image = Image.open(source)
    image.seek(0)
    image.load()
except Exception:
    sys.exit(4)
width, height = image.size
if width < 320 or height < 160 or width > 4 * height or height > 3 * width:
    sys.exit(3)
image = ImageOps.exif_transpose(image)
image = image.convert("RGBA")
if image.getchannel("A").getextrema()[0] < 255:
    # Anything transparent lies on the same paper color as the page, instead of on black.
    paper = Image.new("RGB", image.size, (245, 245, 243))
    paper.paste(image, mask=image.getchannel("A"))
    image = paper
image = image.convert("RGB")
image.thumbnail((640, 640))
image.save(target, "JPEG", quality=80)
print(image.width, image.height)
