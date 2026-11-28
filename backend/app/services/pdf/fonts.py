"""Unicode Noto Sans font registration, HarfBuzz shaping styles, and mixed-script markup."""

from html import escape
from pathlib import Path
from typing import Dict

from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

FONTS_DIR = Path(__file__).resolve().parents[3] / "assets" / "fonts"

FONT_FILES: Dict[str, str] = {
    "NotoSans": "NotoSans-Regular.ttf",
    "NotoSansBold": "NotoSans-Bold.ttf",
    "NotoSansTelugu": "NotoSansTelugu-Regular.ttf",
    "NotoSansDevanagari": "NotoSansDevanagari-Regular.ttf",
    "NotoSansTamil": "NotoSansTamil-Regular.ttf",
    "NotoSansKannada": "NotoSansKannada-Regular.ttf",
    "NotoSansMalayalam": "NotoSansMalayalam-Regular.ttf",
}

PALETTE = {
    "ivory": colors.HexColor("#F7F6F2"),
    "white": colors.HexColor("#FFFFFF"),
    "navy": colors.HexColor("#172536"),
    "steel": colors.HexColor("#416B8A"),
    "sage": colors.HexColor("#758777"),
    "sage_dark": colors.HexColor("#374B39"),
    "warm_grey": colors.HexColor("#777B80"),
    "soft_border": colors.HexColor("#E7E5DF"),
    "amber_bg": colors.HexColor("#FFFBEB"),
    "amber_border": colors.HexColor("#D97706"),
    "danger_bg": colors.HexColor("#FEF2F2"),
    "danger_border": colors.HexColor("#B91C1C"),
    "danger_text": colors.HexColor("#7F1D1D"),
}

_REGISTERED = False


def ensure_fonts_registered() -> None:
    """Register bundled SIL OFL Noto Sans TTF fonts with HarfBuzz shaping enabled."""
    global _REGISTERED
    if _REGISTERED:
        return

    for font_name, filename in FONT_FILES.items():
        font_path = FONTS_DIR / filename
        if not font_path.exists():
            raise FileNotFoundError(
                f"Required licensed Unicode font '{filename}' not found in {FONTS_DIR}."
            )
        if font_name not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(font_name, str(font_path), shapable=True))

    _REGISTERED = True


def _script_font_for_char(ch: str, *, bold: bool = False) -> str:
    code = ord(ch)
    if 0x0C00 <= code <= 0x0C7F:
        return "NotoSansTelugu"
    if 0x0900 <= code <= 0x097F:
        return "NotoSansDevanagari"
    if 0x0B80 <= code <= 0x0BFF:
        return "NotoSansTamil"
    if 0x0C80 <= code <= 0x0CFF:
        return "NotoSansKannada"
    if 0x0D00 <= code <= 0x0D7F:
        return "NotoSansMalayalam"
    return "NotoSansBold" if bold else "NotoSans"


def format_mixed_script_markup(text: str, *, bold: bool = False) -> str:
    """Wrap Unicode script runs in explicit ReportLab ``<font>`` tags.

    Escapes XML characters safely while preserving intra-script word spaces and
    trailing/intra-script ASCII punctuation (when not immediately followed by an
    ASCII alphanumeric token) inside the active Indic font run. Keeping isolated
    ASCII punctuation in ``NotoSans`` immediately after an Indic run triggers a
    ReportLab HarfBuzz glyph-index bleed (rendering ``.`` as ``⌈``/``ω``),
    while keeping Latin tokens such as ``(Clutch ...`` in ``NotoSans`` avoids
    mis-indexing Latin words inside Indic fonts.
    """
    if not text:
        return ""

    latin_font = "NotoSansBold" if bold else "NotoSans"
    indic_attached_punct = set(".,;:!?'\"-")
    char_fonts: list[str] = []
    for ch in text:
        if ch == "\n":
            char_fonts.append("\n")
        elif ord(ch) < 128:
            char_fonts.append(latin_font)
        else:
            char_fonts.append(_script_font_for_char(ch, bold=bold))

    for i in range(1, len(char_fonts)):
        next_is_ascii_alnum = (
            i + 1 < len(text) and text[i + 1].isascii() and text[i + 1].isalnum()
        )
        if (
            text[i] in indic_attached_punct
            and char_fonts[i - 1] not in (latin_font, "\n")
            and not next_is_ascii_alnum
        ):
            char_fonts[i] = char_fonts[i - 1]

    for i in range(1, len(char_fonts) - 1):
        if (
            text[i] == " "
            and char_fonts[i - 1] not in (latin_font, "\n")
            and char_fonts[i - 1] == char_fonts[i + 1]
        ):
            char_fonts[i] = char_fonts[i - 1]

    out_parts: list[str] = []
    current_font: str | None = None
    buffer: list[str] = []

    for ch, target_font in zip(text, char_fonts):
        if target_font == "\n":
            if buffer and current_font is not None:
                out_parts.append(
                    f'<font name="{current_font}">{escape("".join(buffer))}</font>'
                )
            buffer.clear()
            current_font = None
            out_parts.append("<br/>")
            continue

        if target_font != current_font:
            if buffer and current_font is not None:
                out_parts.append(
                    f'<font name="{current_font}">{escape("".join(buffer))}</font>'
                )
            current_font = target_font
            buffer = [ch]
        else:
            buffer.append(ch)

    if buffer and current_font is not None:
        out_parts.append(f'<font name="{current_font}">{escape("".join(buffer))}</font>')

    return "".join(out_parts)


def build_pdf_styles() -> Dict[str, ParagraphStyle]:
    """Return ReportLab ParagraphStyles configured with HarfBuzz shaping."""
    ensure_fonts_registered()
    base = getSampleStyleSheet()

    def _make(
        name: str,
        *,
        font: str = "NotoSans",
        size: float = 9.5,
        leading: float = 14.0,
        color: colors.Color = PALETTE["navy"],
        space_before: float = 0,
        space_after: float = 4,
    ) -> ParagraphStyle:
        style = ParagraphStyle(
            name=name,
            parent=base["Normal"],
            fontName=font,
            fontSize=size,
            leading=leading,
            textColor=color,
            spaceBefore=space_before,
            spaceAfter=space_after,
            wordWrap="CJK" if False else None,
        )
        style.shaping = True
        return style

    return {
        "brand": _make("KRBrand", font="NotoSansBold", size=9, leading=12, color=PALETTE["steel"]),
        "title": _make("KRTitle", font="NotoSansBold", size=17, leading=22, space_after=6),
        "subtitle": _make("KRSubtitle", font="NotoSans", size=10, leading=14, color=PALETTE["warm_grey"], space_after=8),
        "section_heading": _make(
            "KRSection",
            font="NotoSansBold",
            size=11,
            leading=15,
            color=PALETTE["navy"],
            space_before=10,
            space_after=4,
        ),
        "body": _make("KRBody", font="NotoSans", size=9.5, leading=14.5, space_after=4),
        "muted": _make("KRMuted", font="NotoSans", size=8.5, leading=12.5, color=PALETTE["warm_grey"], space_after=3),
        "small_label": _make("KRLabel", font="NotoSansBold", size=8, leading=11, color=PALETTE["steel"], space_after=2),
        "danger": _make("KRDanger", font="NotoSansBold", size=9.5, leading=14, color=PALETTE["danger_text"], space_after=4),
        "warning_body": _make("KRWarnBody", font="NotoSans", size=9, leading=13.5, color=PALETTE["danger_text"], space_after=3),
        "transcript": _make("KRTranscript", font="NotoSans", size=8.5, leading=13, color=PALETTE["navy"], space_after=3),
    }
