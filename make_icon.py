# Draws ui/icon.png, ui/icon.ico and tools/icon-mac.png from the shapes in ui/mark.svg (needs Pillow). Run once.
from PIL import Image, ImageDraw
SHAPES = [[(0,272),(127,175),(127,605.9),(0,706.1)], [(223,105),(361,0),(361,376),(223,376)],
          [(223,451),(361,451),(361,732.9),(223,842.1)], [(441,227.1),(563,129.9),(563,563.9),(441,661.1)]]
N = 2048
im = Image.new("RGBA", (N, N), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
d.rounded_rectangle((32, 32, N - 32, N - 32), 400, fill=(10, 10, 10, 255), outline=(58, 58, 58, 255), width=24)
s = 1400 / 842.1
for p in SHAPES:
    d.polygon([((x - 281.5) * s + N / 2, (y - 421) * s + N / 2) for x, y in p], fill=(242, 242, 239, 255))
im.resize((256, 256), Image.LANCZOS).save("ui/icon.png")
mac = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))  # Apple's icon grid: 824 px of art in 1024
mac.paste(im.resize((824, 824), Image.LANCZOS), (100, 100))
mac.save("tools/icon-mac.png")
im.save("ui/icon.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
