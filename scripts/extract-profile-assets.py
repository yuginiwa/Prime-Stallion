"""Extract and optimize Prime Stallion Company Profile assets into public/.

Reads the local Company Profile PDF (Avida Settings Nuvali Cover edition) and
extracts embedded project photos, team portraits, and the Messenger QR code as
EXIF-stripped WebP/PNG files while preserving existing high-res project sets.
"""
from io import BytesIO
from pathlib import Path
import fitz
from PIL import Image, ImageChops, ImageOps

REPO = Path(__file__).resolve().parent.parent
PDF_PATH = (
    REPO.parent
    / "Documents"
    / "Prime Stallion Company Profile"
    / "Brand Identity Revision"
    / "Prime Stallion Company Profile - Avida Settings Nuvali Cover.pdf"
)
PUBLIC = REPO / "public"

TEAM_XREFS = {
    "annalyn-toledo": 10,
    "martin-bajaro": 11,
    "charnel-jongco": 12,
    "dianne-bajaro": 13,
    "charlotte-jongco": 14,
    "carl-vincent-baydo": 15,
}

# Mapping: project slug -> list of (output filename stem, pdf xref)
PROJECT_XREFS: dict[str, list[tuple[str, int]]] = {
    # Supplement existing high-res Carmona and Tamara sets with key profile shots
    "carmona-renovation": [
        ("bedroom-cabinetry", 99),
        ("fluted-cladding", 101),
        ("slatted-stairwell", 104),
        ("walk-in-closet", 105),
        ("accent-bedroom", 106),
        ("soffit-ceiling", 123),
    ],
    "tamara-renovation": [
        ("bathroom", 66),
    ],
    # Full portfolio projects from Company Profile pp. 6-19
    "fpip-batangas": [
        ("site-overview", 28),
        ("concrete-slab-pour", 34),
        ("curb-gutter-rebar", 31),
        ("road-compaction", 29),
        ("gutter-trench", 35),
        ("rebar-mesh-pour", 37),
        ("finished-industrial-slab", 40),
        ("warehouse-floor-finish", 44),
    ],
    "teresa-subdivision": [
        ("housing-unit", 47),
        ("subdivision-road", 48),
    ],
    "amaia-series-vermosa": [
        ("facade-2025", 118),
        ("interior-2025", 119),
        ("bedroom-2025", 120),
        ("facade-2023", 51),
        ("living-dining-2023", 52),
        ("cove-ceiling-2023", 53),
    ],
    "taifini-copper-conductor": [
        ("finished-ceiling-lighting", 56),
        ("truss-electrical-roughin", 54),
        ("gypsum-partition", 55),
        ("finished-room-2024", 112),
        ("interior-finishing-2024", 113),
    ],
    "darkberry-cafe": [
        ("storefront", 57),
        ("service-counter", 58),
        ("brick-lounge", 59),
    ],
    "cornerstone-executive-village": [
        ("gate-facade", 61),
        ("kitchen-counter", 62),
        ("interior-staircase", 63),
    ],
    "exito-electronics": [
        ("glass-partition", 68),
        ("office-flooring", 67),
        ("corridor-glazing", 69),
    ],
    "bolasco-farm": [
        ("farm-cabin", 71),
        ("steel-carport", 72),
        ("outdoor-lounge", 73),
        ("perimeter-fence", 74),
        ("cabin-interior", 75),
        ("cabin-bathroom", 76),
    ],
    "villas-dasmarinas-highlands": [
        ("facade-gate", 77),
        ("carport-concreting", 78),
        ("exterior-progress", 79),
    ],
    "metroville-tanza": [
        ("kitchen-2023", 82),
        ("living-cove-2023", 81),
        ("bedroom-flooring-2023", 83),
        ("steel-gate-2024", 108),
        ("breakfast-counter-2024", 109),
        ("kitchen-cabinetry-2024", 110),
    ],
    "bellazone-subdivision": [
        ("carport-canopy", 85),
        ("carport-roof-frame", 84),
        ("residence-gate-1", 86),
        ("residence-gate-2", 87),
        ("driveway-pavers-1", 88),
        ("driveway-pavers-2", 89),
    ],
    "woodtown-village": [
        ("staircase-cabinetry", 92),
        ("living-kitchenette", 91),
        ("upper-hallway", 93),
    ],
    "glass-house-loft": [
        ("loft-facade", 94),
        ("mezzanine-interior", 95),
        ("structural-masonry", 96),
    ],
    "amaia-scapes-cavite": [
        ("completed-facade", 115),
        ("cove-ceiling", 116),
        ("construction-stage", 114),
    ],
    "rm-mall-zambales": [
        ("commercial-frontage", 125),
        ("new-metal-roofing", 128),
        ("steel-truss-framing", 130),
        ("roof-deck-span", 132),
        ("rooftop-completion", 134),
        ("before-rehab", 126),
    ],
    "amaia-series-nuvali": [
        ("walkways-landscaping", 139),
        ("amenity-lawn", 140),
        ("retaining-wall-fence", 141),
        ("terraced-grounds", 142),
        ("paved-driveway-ref", 143),
        ("side-yard-ref", 145),
    ],
}

QR_XREF = 217


def trim_near_white_bars(img: Image.Image, max_trim_ratio: float = 0.08) -> Image.Image:
    """Trim thin accidental white margins from embedded PDF crops without cutting photo content."""
    w, h = img.size
    rgb = img.convert("RGB")
    bg = Image.new("RGB", (w, h), (255, 255, 255))
    diff = ImageChops.difference(rgb, bg).convert("L")
    # Threshold to treat >244 luminance as white border
    mask = diff.point(lambda p: 255 if p > 12 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return img
    left, top, right, bottom = bbox
    # Only apply trim on edges that are genuinely thin white bars
    new_left = left if left <= w * max_trim_ratio else 0
    new_top = top if top <= h * max_trim_ratio else 0
    new_right = right if (w - right) <= w * max_trim_ratio else w
    new_bottom = bottom if (h - bottom) <= h * max_trim_ratio else h
    if (new_left, new_top, new_right, new_bottom) != (0, 0, w, h):
        return rgb.crop((new_left, new_top, new_right, new_bottom))
    return rgb


def extract_webp(doc: fitz.Document, xref: int, dest: Path, max_size: tuple[int, int] = (1440, 1200), quality: int = 86) -> None:
    raw = doc.extract_image(xref)
    with Image.open(BytesIO(raw["image"])) as im:
        photo = ImageOps.exif_transpose(im).convert("RGB")
        photo = trim_near_white_bars(photo)
        photo.thumbnail(max_size, Image.Resampling.LANCZOS)
        dest.parent.mkdir(parents=True, exist_ok=True)
        photo.save(dest, "WEBP", quality=quality, method=6)


def main() -> None:
    assert PDF_PATH.exists(), f"Missing PDF: {PDF_PATH}"
    doc = fitz.open(PDF_PATH)

    team_dir = PUBLIC / "team"
    team_dir.mkdir(parents=True, exist_ok=True)
    for stem, xref in TEAM_XREFS.items():
        out = team_dir / f"{stem}.webp"
        extract_webp(doc, xref, out, max_size=(640, 760), quality=88)
        print("team:", out.relative_to(REPO))

    # Extract Messenger QR code cleanly as crisp PNG
    qr_raw = doc.extract_image(QR_XREF)
    with Image.open(BytesIO(qr_raw["image"])) as im:
        qr = im.convert("RGB")
        qr.thumbnail((420, 420), Image.Resampling.NEAREST)
        qr_out = PUBLIC / "brand" / "messenger-qr.png"
        qr_out.parent.mkdir(parents=True, exist_ok=True)
        qr.save(qr_out, "PNG", optimize=True)
        print("brand:", qr_out.relative_to(REPO))

    total = 0
    for slug, items in PROJECT_XREFS.items():
        for stem, xref in items:
            out = PUBLIC / "projects" / slug / f"{stem}.webp"
            extract_webp(doc, xref, out)
            total += 1
    print(f"Extracted {total} project photos across {len(PROJECT_XREFS)} folders.")


if __name__ == "__main__":
    main()
