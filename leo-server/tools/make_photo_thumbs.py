"""为 uploads/photos 下的原图生成「转正 + 缩放」缩略图。

- 读取 EXIF Orientation 并把像素转正（手机竖拍的照片在网页里不会歪）
- 最长边缩到 MAX_EDGE，JPEG q82，保留 ICC 色彩配置
- 输出到 uploads/photos/thumbs/<同名>.jpg，原图完全不动
- 前端通过 /uploads/photos/thumbs/<同名>.jpg 访问，缺失时自动回退原图

用法（在 leo-server 目录下）：
    python tools/make_photo_thumbs.py            # 只补缺失/过期的
    python tools/make_photo_thumbs.py --force    # 全部重新生成
新增照片后重跑一次即可。
"""
import argparse
import os
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
SRC_DIR = os.path.abspath(os.path.join(HERE, "..", "uploads", "photos"))
OUT_DIR = os.path.join(SRC_DIR, "thumbs")

MAX_EDGE = 1600
QUALITY = 82
EXTS = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp")


def generate(src_path, dst_path):
    with Image.open(src_path) as im:
        icc = im.info.get("icc_profile")
        exif = im.getexif()
        im = ImageOps.exif_transpose(im)
        if im.mode not in ("RGB", "L"):
            im = im.convert("RGB")
        elif im.mode == "L":
            im = im.convert("RGB")
        im.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
        im.save(
            dst_path,
            "JPEG",
            quality=QUALITY,
            optimize=True,
            progressive=True,
            icc_profile=icc,
        )
        return im.size


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="忽略时间戳，全部重生成")
    args = parser.parse_args()

    if not os.path.isdir(SRC_DIR):
        raise SystemExit("找不到照片目录: %s" % SRC_DIR)
    os.makedirs(OUT_DIR, exist_ok=True)

    made = skipped = failed = 0
    for name in sorted(os.listdir(SRC_DIR)):
        if not name.lower().endswith(EXTS):
            continue
        src = os.path.join(SRC_DIR, name)
        if not os.path.isfile(src):
            continue
        dst = os.path.join(OUT_DIR, os.path.splitext(name)[0] + ".jpg")
        if (
            not args.force
            and os.path.exists(dst)
            and os.path.getmtime(dst) >= os.path.getmtime(src)
        ):
            skipped += 1
            continue
        try:
            size = generate(src, dst)
            made += 1
            print("%-38s -> %-38s %s %d KB" % (name, os.path.basename(dst), size, os.path.getsize(dst) // 1024))
        except Exception as e:  # noqa: BLE001
            failed += 1
            print("FAILED %s: %s" % (name, e))

    print("done: %d generated, %d skipped, %d failed" % (made, skipped, failed))


if __name__ == "__main__":
    main()
