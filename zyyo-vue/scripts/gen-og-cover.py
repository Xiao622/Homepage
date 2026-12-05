"""生成分享预览图 public/og-cover.jpg（1200×630）。

纯排版版本：深色底 + 淡粉光斑 + 衬线字，不用背景插画（避免把第三方壁纸的水印带进分享卡）。
"""
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = r'public/og-cover.jpg'
W, H = 1200, 630

FONT_SERIF = r'C:\Windows\Fonts\georgia.ttf'
FONT_SERIF_BOLD = r'C:\Windows\Fonts\georgiab.ttf'
FONT_CN = r'C:\Windows\Fonts\msyh.ttc'
FONT_MONO = r'C:\Windows\Fonts\consola.ttf'

# 底色：从左上 #141317 到右下 #0b0b0d 的渐变
base = Image.new('RGB', (W, H), (11, 11, 13))
top = Image.new('RGB', (W, H), (22, 21, 26))
grad = Image.new('L', (W, H))
gd = ImageDraw.Draw(grad)
for y in range(H):
    gd.line([(0, y), (W, y)], fill=int(255 * (1 - y / H) * 0.75))
base = Image.composite(top, base, grad)

# 右上角粉色光斑 + 左下角微弱光斑
glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
gd2 = ImageDraw.Draw(glow)
gd2.ellipse([760, -240, 1400, 400], fill=(255, 130, 130, 46))
gd2.ellipse([-320, 420, 380, 1120], fill=(255, 130, 130, 20))
glow = glow.filter(ImageFilter.GaussianBlur(110))
base = Image.alpha_composite(base.convert('RGBA'), glow).convert('RGB')
d = ImageDraw.Draw(base)

# 一圈很淡的描边，缩略图下有"卡片"的轮廓
d.rounded_rectangle([24, 24, W - 24, H - 24], radius=22, outline=(58, 56, 66), width=1)

f_logo = ImageFont.truetype(FONT_SERIF_BOLD, 108)
f_cn = ImageFont.truetype(FONT_CN, 32)
f_en = ImageFont.truetype(FONT_SERIF, 23)
f_mono = ImageFont.truetype(FONT_MONO, 18)

d.text((96, 176), 'Leo', font=f_logo, fill=(245, 245, 245))
# 句号用强调色，和站内 Logo 的处理保持一致
leo_w = d.textlength('Leo', font=f_logo)
d.text((96 + leo_w, 176), '.', font=f_logo, fill=(255, 130, 130))

d.text((96, 322), '慢慢写，慢慢生活。', font=f_cn, fill=(198, 198, 206))
d.text((96, 384), 'notes on code, design and everyday life', font=f_en, fill=(138, 138, 148))

d.line([(96, 462), (214, 462)], fill=(255, 130, 130), width=2)
d.text((96, 492), 'fuxiaotian.tech', font=f_mono, fill=(150, 150, 162))

# 右下角的小标记（手动画一个菱形，避免字体缺字变豆腐块）
cx, cy = W - 168, H - 66
d.polygon([(cx, cy - 9), (cx + 9, cy), (cx, cy + 9), (cx - 9, cy)], fill=(255, 130, 130))
d.text((cx + 22, cy - 12), 'LEO', font=f_mono, fill=(120, 118, 130))

base.save(OUT, 'JPEG', quality=88, optimize=True, progressive=True)
print('saved', OUT, base.size)
