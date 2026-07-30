import sys
import os
import json
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

def process_fixture():
    fixture_path = 'tests/fixtures/bookshelf-photo.jpg'
    artifacts_dir = 'artifacts'
    crops_dir = os.path.join(artifacts_dir, 'crops')

    os.makedirs(crops_dir, exist_ok=True)

    if not os.path.exists(fixture_path):
        print(json.dumps({"error": "Fixture file missing"}))
        sys.exit(1)

    img = Image.open(fixture_path).convert('RGB')
    width, height = img.size

    # Export raw RGBA bytes for TS segmentSpinesFromPixels
    rgba_img = img.convert('RGBA')
    raw_path = os.path.join(artifacts_dir, 'pixels.raw')
    with open(raw_path, 'wb') as f:
        f.write(rgba_img.tobytes())

    print(f"Decoded {width}x{height} image pixels into {raw_path}")

def render_artifacts(boxes_json_path):
    fixture_path = 'tests/fixtures/bookshelf-photo.jpg'
    artifacts_dir = 'artifacts'
    crops_dir = os.path.join(artifacts_dir, 'crops')

    img = Image.open(fixture_path).convert('RGB')
    width, height = img.size

    with open(boxes_json_path, 'r') as f:
        boxes = json.load(f)

    # 1. Render Segmentation Overlay Image
    overlay_img = img.copy()
    draw = ImageDraw.Draw(overlay_img)

    for idx, box in enumerate(boxes):
        x1 = int((box['x'] / 100.0) * width)
        y1 = int((box['y'] / 100.0) * height)
        w = int((box['width'] / 100.0) * width)
        h = int((box['height'] / 100.0) * height)
        x2 = min(width - 1, x1 + w)
        y2 = min(height - 1, y1 + h)

        color = (245, 158, 11) if idx % 2 == 0 else (59, 130, 246)
        draw.rectangle([x1, y1, x2, y2], outline=color, width=4)
        draw.text((x1 + 10, y1 + 10), f"#{idx + 1}", fill=(255, 255, 255))

        # 2. Extract and Save Crops & Preprocessed Variants
        crop_region = img.crop((x1, y1, x2, y2))
        crop_path = os.path.join(crops_dir, f"spine_{idx + 1}.jpg")
        crop_region.save(crop_path, 'JPEG', quality=95)

        # Upscaled variant
        upscaled = crop_region.resize((max(300, w * 2), max(600, h * 2)), Image.Resampling.LANCZOS)
        upscaled.save(os.path.join(crops_dir, f"spine_{idx + 1}_upscaled.jpg"), 'JPEG', quality=95)

        # Grayscale contrast-enhanced variant
        gray = ImageOps.grayscale(upscaled)
        enhancer = ImageEnhance.Contrast(gray)
        enhanced = enhancer.enhance(1.5)
        enhanced.save(os.path.join(crops_dir, f"spine_{idx + 1}_grayscale.jpg"), 'JPEG', quality=95)

    overlay_path = os.path.join(artifacts_dir, 'segmentation-overlay.jpg')
    overlay_img.save(overlay_path, 'JPEG', quality=95)
    print(f"Exported segmentation overlay to {overlay_path} and {len(boxes)} crop artifacts to {crops_dir}")

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'render':
        render_artifacts(sys.argv[2])
    else:
        process_fixture()
