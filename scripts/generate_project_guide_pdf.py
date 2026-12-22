from pathlib import Path
import re

import arabic_reshaper
from bidi.algorithm import get_display
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "UGTE_Project_Guide_AR.md"
OUTPUT = ROOT / "docs" / "UGTE_Project_Guide_AR.pdf"
FONT = Path("/run/host/fonts/truetype/noto/NotoSansArabic-Regular.ttf")
BOLD_FONT = Path("/run/host/fonts/truetype/noto/NotoSansArabic-Bold.ttf")
if not BOLD_FONT.exists():
    BOLD_FONT = FONT

pdfmetrics.registerFont(TTFont("Arabic", str(FONT)))
pdfmetrics.registerFont(TTFont("Arabic-Bold", str(BOLD_FONT)))

styles = getSampleStyleSheet()
title = ParagraphStyle("TitleArabic", parent=styles["Title"], fontName="Arabic-Bold", fontSize=23, leading=32, alignment=TA_RIGHT, textColor=colors.HexColor("#172033"), spaceAfter=16)
h2 = ParagraphStyle("Heading2Arabic", parent=styles["Heading2"], fontName="Arabic-Bold", fontSize=16, leading=24, alignment=TA_RIGHT, textColor=colors.HexColor("#9A6712"), spaceBefore=14, spaceAfter=8)
h3 = ParagraphStyle("Heading3Arabic", parent=styles["Heading3"], fontName="Arabic-Bold", fontSize=12, leading=19, alignment=TA_RIGHT, textColor=colors.HexColor("#1C314D"), spaceBefore=9, spaceAfter=4)
body = ParagraphStyle("BodyArabic", parent=styles["BodyText"], fontName="Arabic", fontSize=9.6, leading=17, alignment=TA_RIGHT, textColor=colors.HexColor("#263244"), spaceAfter=6)
bullet = ParagraphStyle("BulletArabic", parent=body, rightIndent=8, leftIndent=0, firstLineIndent=0)
table_style = ParagraphStyle("TableArabic", parent=body, fontSize=8.4, leading=14, spaceAfter=0)


def visual_text(text: str) -> str:
    text = text.replace("**", "").replace("`", "")
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return get_display(arabic_reshaper.reshape(text))


def on_page(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(colors.HexColor("#D9DEE8"))
    canvas.line(38, 31, A4[0] - 38, 31)
    canvas.setFont("Arabic", 8)
    canvas.setFillColor(colors.HexColor("#697586"))
    canvas.drawRightString(A4[0] - 38, 19, f"UGTE  ·  {doc.page}")
    canvas.restoreState()


def build():
    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    story = []
    table_rows = []

    def flush_table():
        nonlocal table_rows
        if not table_rows:
            return
        data = []
        for row in table_rows:
            data.append([Paragraph(visual_text(cell.strip()), table_style) for cell in row])
        table = Table(data, colWidths=[252, 252], repeatRows=1, hAlign="RIGHT")
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EEF2F7")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#172033")),
            ("FONTNAME", (0, 0), (-1, 0), "Arabic-Bold"),
            ("FONTNAME", (0, 1), (-1, -1), "Arabic"),
            ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#CDD5E1")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("ALIGN", (0, 0), (-1, -1), "RIGHT"),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]))
        story.extend([table, Spacer(1, 8)])
        table_rows = []

    for line in lines:
        stripped = line.strip()
        if stripped.startswith("|"):
            cells = [cell for cell in stripped.strip("|").split("|")]
            if all(re.fullmatch(r"\s*:?-{3,}:?\s*", cell) for cell in cells):
                continue
            table_rows.append(cells)
            continue
        flush_table()
        if not stripped:
            story.append(Spacer(1, 3))
        elif stripped.startswith("### "):
            story.append(Paragraph(visual_text(stripped[4:]), h3))
        elif stripped.startswith("## "):
            story.append(Paragraph(visual_text(stripped[3:]), h2))
        elif stripped.startswith("# "):
            story.append(Paragraph(visual_text(stripped[2:]), title))
        elif stripped.startswith("- "):
            story.append(Paragraph("•  " + visual_text(stripped[2:]), bullet))
        elif re.match(r"\d+\.\s", stripped):
            story.append(Paragraph(visual_text(stripped), bullet))
        else:
            story.append(Paragraph(visual_text(stripped), body))
    flush_table()

    doc = SimpleDocTemplate(str(OUTPUT), pagesize=A4, rightMargin=38, leftMargin=38, topMargin=42, bottomMargin=43, title="دليل منصة UGTE", author="UGTE")
    doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
    print(OUTPUT)


if __name__ == "__main__":
    build()
