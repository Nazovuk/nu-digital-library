import os
from PIL import Image, ImageDraw, ImageFont

def generate_bookshelf_photo():
    os.makedirs('tests/fixtures', exist_ok=True)
    img_width = 1600
    img_height = 1000

    # Create dark wood background for shelf
    img = Image.new('RGB', (img_width, img_height), color=(30, 25, 20))
    draw = ImageDraw.Draw(img)

    # Shelf top and bottom borders (wood planks)
    draw.rectangle([0, 0, img_width, 60], fill=(20, 15, 10))
    draw.rectangle([0, 940, img_width, 1000], fill=(20, 15, 10))

    # 8 Book Spines with unequal realistic widths and distinct colors
    spines_data = [
        {"title": "Bazen Olmaz", "author": "Bülent Eczacıbaşı", "width": 170, "color": (25, 40, 75)},
        {"title": "Bunu Herkes Bilir", "author": "İlber Ortaylı", "width": 150, "color": (75, 25, 25)},
        {"title": "Outliers", "author": "Malcolm Gladwell", "width": 210, "color": (20, 70, 45)},
        {"title": "The Personal MBA", "author": "Josh Kaufman", "width": 240, "color": (15, 25, 35)},
        {"title": "Yasar Ne Yasar Ne Yasamaz", "author": "Aziz Nesin", "width": 160, "color": (60, 30, 75)},
        {"title": "The Snowball", "author": "Alice Schroeder", "width": 220, "color": (80, 50, 20)},
        {"title": "Thinking, Fast and Slow", "author": "Daniel Kahneman", "width": 250, "color": (30, 35, 45)},
        {"title": "CEO Sirlari", "author": "Ram Charan", "width": 160, "color": (70, 20, 40)},
    ]

    current_x = 20
    spine_top = 60
    spine_bottom = 940

    try:
        font_title = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 32)
        font_author = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 22)
    except Exception:
        font_title = ImageFont.load_default()
        font_author = ImageFont.load_default()

    for idx, sp in enumerate(spines_data):
        x1 = current_x
        x2 = current_x + sp["width"] - 6 # 6px gap/boundary between spines

        # Draw spine background
        draw.rectangle([x1, spine_top, x2, spine_bottom], fill=sp["color"])

        # Draw dark vertical boundary line between books
        draw.line([x2, spine_top, x2, spine_bottom], fill=(10, 10, 10), width=4)
        draw.line([x1, spine_top, x1, spine_bottom], fill=(5, 5, 5), width=2)

        # Create temporary text image for rotation (vertical book title)
        txt_img = Image.new('RGBA', (spine_bottom - spine_top, sp["width"]), (255, 255, 255, 0))
        txt_draw = ImageDraw.Draw(txt_img)

        # Draw title and author
        txt_draw.text((80, 15), sp["title"], font=font_title, fill=(255, 255, 255, 255))
        txt_draw.text((80, 60), sp["author"], font=font_author, fill=(220, 220, 220, 255))

        # Rotate text 90 degrees CCW / CW for vertical spine alignment
        rotated_txt = txt_img.rotate(90, expand=True)

        # Paste onto main shelf image
        img.paste(rotated_txt, (x1 + 10, spine_top + 40), rotated_txt)

        current_x = x2 + 6

    # Save fixture image
    output_path = 'tests/fixtures/bookshelf-photo.jpg'
    img.save(output_path, 'JPEG', quality=95)
    print(f"Generated physical bookshelf image fixture: {output_path} ({img_width}x{img_height})")

if __name__ == '__main__':
    generate_bookshelf_photo()
