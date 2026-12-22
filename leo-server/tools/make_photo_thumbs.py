"""为 uploads/photos 下的原图生成「转正 + 缩放」缩略图。

- 读取 EXIF Orientation 并把像素转正（手机竖拍的照片在网页里不会歪）
- 两个档位，一次读图出两份：
    thumbs/     最长边 1600，q82  —— 大图弹窗（灯箱）用
    thumbs-sm/  最长边 480，q76   —— 相册网格「样张」用（约 20–40KB）
- 保留 ICC 色彩配置，原图完全不动
- 前端优先取样张，点开才取 1600，两者都缺时才回退原图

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
OUT_SMALL_DIR = os.path.join(SRC_DIR, "thumbs-sm")

MAX_EDGE = 1600
QUALITY = 82
SMALL_EDGE = 480
SMALL_QUALITY = 76
EXTS = (".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp")


def generate(src_path, dst_path, small_dst_path):
    with Image.open(src_path) as im:
        icc = im.info.get("icc_profile")
        im = ImageOps.exif_transpose(im)
        if im.mode != "RGB":
            im = im.convert("RGB")

        large = im.copy()
        large.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
        large.save(
            dst_path,
            "JPEG",
            quality=QUALITY,
            optimize=True,
            progressive=True,
            icc_profile=icc,
        )

        small = im.copy()
        small.thumbnail((SMALL_EDGE, SMALL_EDGE), Image.LANCZOS)
        small.save(
            small_dst_path,
            "JPEG",
            quality=SMALL_QUALITY,
            optimize=True,
            progressive=True,
        )
        return large.size, small.size


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="忽略时间戳，全部重生成")
    args = parser.parse_args()

    if not os.path.isdir(SRC_DIR):
        raise SystemExit("找不到照片目录: %s" % SRC_DIR)
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(OUT_SMALL_DIR, exist_ok=True)

    made = skipped = failed = 0
    for name in sorted(os.listdir(SRC_DIR)):
        if not name.lower().endswith(EXTS):
            continue
        src = os.path.join(SRC_DIR, name)
        if not os.path.isfile(src):
            continue
        stem = os.path.splitext(name)[0]
        dst = os.path.join(OUT_DIR, stem + ".jpg")
        small_dst = os.path.join(OUT_SMALL_DIR, stem + ".jpg")
        fresh = (
            os.path.exists(dst)
            and os.path.exists(small_dst)
            and os.path.getmtime(dst) >= os.path.getmtime(src)
            and os.path.getmtime(small_dst) >= os.path.getmtime(src)
        )
        if not args.force and fresh:
            skipped += 1
            continue
        try:
            large_size, small_size = generate(src, dst, small_dst)
            made += 1
            print(
                "%-34s -> 1600 %-10s %4d KB | 480 %-10s %3d KB"
                % (
                    name,
                    "%dx%d" % large_size,
                    os.path.getsize(dst) // 1024,
                    "%dx%d" % small_size,
                    os.path.getsize(small_dst) // 1024,
                )
            )
        except Exception as e:  # noqa: BLE001
            failed += 1
            print("FAILED %s: %s" % (name, e))

    print("done: %d generated, %d skipped, %d failed" % (made, skipped, failed))


if __name__ == "__main__":
    main()
