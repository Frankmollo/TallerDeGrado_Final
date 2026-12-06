import os
from typing import Tuple

from PIL import Image, ImageDraw, ImageFont

OUTPUT_DIR = "uploads/images"
CANVAS_WIDTH = 800
CANVAS_HEIGHT = 500

WHITE_ALPHA_05 = (255, 255, 255, 13)
WHITE_ALPHA_10 = (255, 255, 255, 26)
WHITE_ALPHA_20 = (255, 255, 255, 51)

MOCK_APPS = {
    "ui_inventario.png": ("Inventario Pro", "#3b82f6", "#1e3a8a"),
    "ui_delivery.png": ("Delivery Express", "#10b981", "#064e3b"),
    "ui_chatbot.png": ("Chatbot IA", "#8b5cf6", "#4c1d95"),
    "ui_crm.png": ("CRM Universitario", "#f59e0b", "#78350f"),
    "ui_pos.png": ("Punto de Venta", "#ec4899", "#701a75"),
    "ui_facturas.png": ("Facturas IA", "#ef4444", "#7f1d1d"),
    "ui_ecommerce.png": ("E-commerce Template", "#14b8a6", "#115e59"),
    "ui_fitness.png": ("Fitness App", "#6366f1", "#312e81"),
}


def _hex_to_rgb(hex_color: str) -> Tuple[int, int, int]:
    return (
        int(hex_color[1:3], 16),
        int(hex_color[3:5], 16),
        int(hex_color[5:7], 16),
    )


def _create_vertical_gradient(top_hex: str, bottom_hex: str) -> Image.Image:
    base_image = Image.new("RGBA", (CANVAS_WIDTH, CANVAS_HEIGHT))
    draw = ImageDraw.Draw(base_image)
    r1, g1, b1 = _hex_to_rgb(top_hex)
    r2, g2, b2 = _hex_to_rgb(bottom_hex)

    for y in range(CANVAS_HEIGHT):
        ratio = y / float(CANVAS_HEIGHT)
        red = int(r1 * (1 - ratio) + r2 * ratio)
        green = int(g1 * (1 - ratio) + g2 * ratio)
        blue = int(b1 * (1 - ratio) + b2 * ratio)
        draw.line((0, y, CANVAS_WIDTH, y), fill=(red, green, blue, 255))

    return base_image


def _create_ui_overlay(title: str) -> Image.Image:
    overlay = Image.new("RGBA", (CANVAS_WIDTH, CANVAS_HEIGHT), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    draw.rectangle([40, 40, 760, 80], fill=WHITE_ALPHA_10, outline=WHITE_ALPHA_20)
    draw.ellipse([60, 55, 70, 65], fill=(239, 68, 68, 255))
    draw.ellipse([80, 55, 90, 65], fill=(245, 158, 11, 255))
    draw.ellipse([100, 55, 110, 65], fill=(16, 185, 129, 255))

    draw.rectangle([40, 100, 760, 460], fill=WHITE_ALPHA_05, outline=WHITE_ALPHA_10)
    draw.rectangle([80, 140, 360, 420], fill=WHITE_ALPHA_05, outline=WHITE_ALPHA_10)
    draw.rectangle([400, 140, 720, 260], fill=WHITE_ALPHA_05, outline=WHITE_ALPHA_10)
    draw.rectangle([400, 300, 720, 420], fill=WHITE_ALPHA_05, outline=WHITE_ALPHA_10)

    draw.rectangle([100, 160, 340, 180], fill=WHITE_ALPHA_20)
    draw.rectangle([100, 200, 240, 215], fill=WHITE_ALPHA_10)
    draw.rectangle([100, 230, 280, 245], fill=WHITE_ALPHA_10)

    draw.rectangle([420, 160, 680, 180], fill=WHITE_ALPHA_20)
    draw.rectangle([420, 200, 560, 215], fill=WHITE_ALPHA_10)

    font = ImageFont.load_default()
    draw.text((100, 320), title, fill=(255, 255, 255, 255), font=font)
    return overlay


def generate_mock_images() -> None:
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    for filename, (title, top_color, bottom_color) in MOCK_APPS.items():
        base_image = _create_vertical_gradient(top_color, bottom_color)
        overlay = _create_ui_overlay(title)
        composed = Image.alpha_composite(base_image, overlay).convert("RGB")
        composed.save(os.path.join(OUTPUT_DIR, filename))
        print(f"Imagen generada con éxito: {filename}")


if __name__ == "__main__":
    generate_mock_images()
