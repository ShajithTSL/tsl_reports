# Copyright (c) 2026, TSL Electronics Services LLC
"""Sign-off at the bottom of the last page, without keeping that space free on every page.

wkhtmltopdf cannot place something "at the bottom of the last page", and Frappe switches JavaScript off
in the PDF body. So the PDF is made twice:
  1. the sign-off is printed right after the content (no space reserved on the other pages);
  2. we read where it landed (two invisible markers around it), add exactly the empty space above it
     that moves it down to the bottom of that page, and print again.
If anything does not add up, the first PDF is returned (sign-off right after the content).

Used through Frappe's "pdf_generator" hook (Frappe v15): the print format "Technical Report Blocks"
has PDF Generator = "tsl_reports".
"""

import io
import re

import frappe

GENERATOR = "tsl_reports"
PRINT_FORMAT = "Technical Report Blocks"
TOP, END = "TRSIGTOP", "TRSIGEND"
PAD = 'class="tr-sig-pad" style="height:0mm"'
PT_MM = 25.4 / 72


def two_pass_available():
	"""Jinja: can the PDF use the two-pass sign-off? (else the template keeps it in the page footer)"""
	try:
		from frappe.utils import print_utils  # noqa: F401  (Frappe v15+)
		import inspect

		if "pdf_generator" not in inspect.getsource(print_utils.get_print):
			return False
		return frappe.get_cached_value("Print Format", PRINT_FORMAT, "pdf_generator") == GENERATOR
	except Exception:
		return False


def set_generator():
	"""after_migrate: let the print format use this generator (where Frappe supports it)."""
	try:
		if not frappe.db.exists("Print Format", PRINT_FORMAT):
			return
		if not frappe.get_meta("Print Format").has_field("pdf_generator"):
			return
		if frappe.db.get_value("Print Format", PRINT_FORMAT, "pdf_generator") != GENERATOR:
			frappe.db.set_value("Print Format", PRINT_FORMAT, "pdf_generator", GENERATOR, update_modified=False)
			frappe.clear_cache(doctype="Print Format")
	except Exception:
		frappe.log_error(title="tsl_reports: could not set the PDF generator")


def _markers(pdf):
	"""(page index, y of TOP marker, y of END marker in mm from the page top, page height mm, pages) – last sign-off."""
	from pypdf import PdfReader

	reader = PdfReader(io.BytesIO(pdf))
	found = None
	for i, page in enumerate(reader.pages):
		h = float(page.mediabox.height)
		hits = {}

		def visit(text, cm, tm, font, size, hits=hits, h=h):
			for key in (TOP, END):
				if key in (text or ""):
					tx, ty = tm[4], tm[5]
					y = cm[1] * tx + cm[3] * ty + cm[5]  # pdf points from the bottom
					hits[key] = (h - y) * PT_MM

		try:
			page.extract_text(visitor_text=visit)
		except Exception:
			continue
		if TOP in hits or END in hits:
			found = (i, hits.get(TOP), hits.get(END), h * PT_MM, len(reader.pages))
	return found


def _bottom_margin(html):
	m = re.search(r"\.print-format\s*\{[^}]*?margin-bottom:\s*([\d.]+)mm", html)
	return float(m.group(1)) if m else 15.0


def pdf_generator(print_format=None, html=None, options=None, output=None, pdf_generator=None):
	if pdf_generator != GENERATOR:
		return None
	from frappe.utils.pdf import get_pdf

	first = get_pdf(html, options=dict(options or {}))
	if PAD not in (html or ""):
		return first
	try:
		pos = _markers(first)
		if not pos:
			return first
		page, top, end, page_h, pages = pos
		if top is None or end is None or end < top:
			return first  # sign-off split over two pages – leave it
		limit = page_h - _bottom_margin(html)
		gap = limit - end - 4  # 4 mm: the last text line below the END marker + safety
		if gap < 3:
			return first  # already at the bottom
		second = get_pdf(html.replace(PAD, f'class="tr-sig-pad" style="height:{gap:.1f}mm"', 1), options=dict(options or {}))
		pos2 = _markers(second)
		# only use it if nothing moved to another page
		if pos2 and pos2[0] == page and pos2[4] == pages and pos2[1] is not None and pos2[2] is not None:
			return second
	except Exception:
		frappe.log_error(title="tsl_reports: sign-off placement failed")
	return first
