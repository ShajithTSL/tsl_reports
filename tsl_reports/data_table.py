# Copyright (c) 2026, TSL Electronics Services LLC
"""'Table from linked document' block (block type "Data Table").

The rows come straight from a child table – of the report itself or of a document it links to,
e.g. the Evaluation Report's "items" – so no copy of that table is needed on the report.

Block fields
  source       where the rows come from:
                 items                      child table "items" of the report
                 evaluation_report.items    follow the Link field "evaluation_report", then its "items"
                 job.items                  the report's Job Document (Report Setup), then its "items"
  sl_no        1 = print a "Sl. No" column
  col_config   JSON – the columns and the values typed per row:
      {"cols": [{"id": "a1", "h": "Description", "f": "description"},           field of the row
                {"id": "b2", "h": "Remarks", "k": "text"},                       custom column (typed per row)
                {"id": "c3", "h": "Pass / Fail / N/A", "k": "choice",
                 "o": "Pass, Fail, N/A"}],                                       tick boxes, one picked per row
       "ff": "status", "fv": "Faulty, Damaged",   optional row filter (field + values; "!" in front = not)
       "vals": {"<row name>": {"b2": "text", "c3": "Pass"}},
       "hide": ["<row name>"],                    source rows not printed
       "extra": [{"id": "x1", "a1": "typed", "c3": "Fail"}]}   rows added by hand (printed after the source rows)
"""

import json

import frappe
from frappe import _

from tsl_reports.header_fill import _job, _linked, _value

TABLE_TYPES = ("Table", "Table MultiSelect")
SKIP = {"Section Break", "Column Break", "Tab Break", "HTML", "Button", "Fold", "Heading", "Table",
		"Table MultiSelect", "Password", "Signature", "Image"}


def parse(cfg):
	if isinstance(cfg, dict):
		return cfg
	try:
		out = json.loads(cfg or "{}")
		return out if isinstance(out, dict) else {}
	except Exception:
		return {}


def source_rows(doc, source):
	"""Child rows for a source path (see module docstring)."""
	segs = [s for s in (source or "").split(".") if s]
	if not segs or not doc:
		return []
	cur = [doc]
	for i, seg in enumerate(segs):
		last = i == len(segs) - 1
		nxt = []
		for d in cur:
			if seg == "job" and d is doc and not d.meta.get_field("job"):
				j = _job(doc)
				if j:
					nxt.append(j)
				continue
			df = d.meta.get_field(seg)
			if not df:
				continue
			if df.fieldtype in TABLE_TYPES:
				if last:
					nxt.extend(d.get(seg) or [])
			elif df.fieldtype in ("Link", "Dynamic Link") and not last:
				ld = _linked(d, df)
				if ld:
					nxt.append(ld)
		cur = nxt
		if not cur:
			return []
	return [r for r in cur if getattr(r, "parentfield", None)]


def _cell(row, fieldname):
	if fieldname in ("idx", "#"):
		return str(row.get("idx") or "")
	df = row.meta.get_field(fieldname)
	if not df:
		v = row.get(fieldname)
		return "" if v is None else str(v)
	return _value(row, df)


def _keep(row, cfg):
	ff = (cfg.get("ff") or "").strip()
	fv = (cfg.get("fv") or "").strip()
	if not ff or not fv:
		return True
	neg = fv.startswith("!")
	wanted = [x.strip().lower() for x in fv.lstrip("!").split(",") if x.strip()]
	raw = str(row.get(ff) if row.get(ff) is not None else "").strip().lower()
	shown = _cell(row, ff).strip().lower()
	hit = raw in wanted or shown in wanted
	return not hit if neg else hit


def default_cols(child_doctype):
	"""List-view fields of the child table (max 4) – used when no columns are set yet."""
	if not child_doctype:
		return []
	meta = frappe.get_meta(child_doctype)
	fields = [df for df in meta.fields if df.fieldtype not in SKIP and not df.hidden]
	pick = [df for df in fields if df.in_list_view] or fields
	return [{"id": frappe.generate_hash(length=6), "h": df.label or df.fieldname, "f": df.fieldname} for df in pick[:4]]


def data_table(doc, block):
	"""Everything the print format needs for one Data Table block (Jinja method)."""
	cfg = parse(block.get("col_config"))
	rows = [r for r in source_rows(doc, block.get("source")) if _keep(r, cfg)]
	cols = [c for c in (cfg.get("cols") or []) if isinstance(c, dict)]
	if not cols and rows:
		cols = default_cols(rows[0].doctype)
	vals = cfg.get("vals") or {}
	hide = set(cfg.get("hide") or [])

	def make(src_row, mine):
		cells = []
		for c in cols:
			kind = c.get("k") or "field"
			if kind == "choice":
				opts = [x.strip() for x in (c.get("o") or "").replace("\n", ",").split(",") if x.strip()]
				cells.append({"opts": opts, "v": mine.get(c.get("id")) or ""})
			elif kind == "text" or src_row is None:
				cells.append({"t": str(mine.get(c.get("id")) or "")})
			else:
				cells.append({"t": _cell(src_row, c.get("f") or "")})
		return cells

	out_rows = [make(r, vals.get(r.name) or {}) for r in rows if r.name not in hide]
	out_rows += [make(None, ex) for ex in (cfg.get("extra") or []) if isinstance(ex, dict)]
	return {
		"heads": [c.get("h") or "" for c in cols],
		"kinds": [c.get("k") or "field" for c in cols],
		"rows": out_rows,
		"sl": 1 if block.get("sl_no") else 0,
	}


def strip_values(cfg_text):
	"""For templates: keep the columns, drop the per-row values."""
	cfg = parse(cfg_text)
	if not cfg:
		return cfg_text
	choice_ids = {c.get("id") for c in (cfg.get("cols") or []) if isinstance(c, dict) and c.get("k") == "choice"}
	cfg.pop("vals", None)
	cfg.pop("hide", None)
	# rows added by hand stay (e.g. standard rows), without this job's ticks
	cfg["extra"] = [{k: v for k, v in ex.items() if k not in choice_ids}
					for ex in (cfg.get("extra") or []) if isinstance(ex, dict)]
	return json.dumps(cfg)


# ----------------------------------------------------------------------------- editor helpers
def _fields(child_doctype):
	meta = frappe.get_meta(child_doctype)
	return [{"fieldname": df.fieldname, "label": df.label or df.fieldname, "in_list_view": df.in_list_view or 0}
			for df in meta.fields if df.fieldtype not in SKIP and not df.hidden]


@frappe.whitelist()
def get_sources(doctype, job_doctype=None):
	"""Tables the rows can come from: the report's own tables, tables of linked documents, the job document."""
	from tsl_reports.constants import TARGET_DOCTYPE, TEMPLATE_DOCTYPE

	if doctype == TEMPLATE_DOCTYPE:  # a template is used on reports – offer the report's tables
		doctype = TARGET_DOCTYPE
	frappe.has_permission(doctype, "read", throw=True)
	meta = frappe.get_meta(doctype)
	out = []
	for df in meta.fields:
		if df.fieldtype in TABLE_TYPES and not df.fieldname.startswith("tr_") and df.options:
			out.append({"source": df.fieldname, "label": _("This report") + " › " + (df.label or df.fieldname),
						"child": df.options, "fields": _fields(df.options)})
	links = [df for df in meta.fields if df.fieldtype == "Link" and df.options
			 and df.options not in ("DocType", "User", "Role", "Print Format", "Letter Head", "Report Header Format",
									"Technical Report Template", "Currency", "Company", "Branch", "Employee")]
	if job_doctype:
		links.append(frappe._dict(fieldname="job", label=_("Job Document"), options=job_doctype))
	for df in links:
		if not frappe.db.exists("DocType", df.options):
			continue
		lm = frappe.get_meta(df.options)
		if lm.istable or lm.issingle:
			continue
		for tf in lm.fields:
			if tf.fieldtype in TABLE_TYPES and tf.options:
				out.append({"source": f"{df.fieldname}.{tf.fieldname}",
							"label": f"{df.label or df.fieldname} ({df.options}) › {tf.label or tf.fieldname}",
							"child": tf.options, "fields": _fields(tf.options), "linked": df.options})
	# the Evaluation Report "items" first
	out.sort(key=lambda s: (0 if "evaluation" in (s.get("linked") or "").lower() and s["source"].endswith(".items")
							else 1 if s.get("linked") else 2))
	return out


@frappe.whitelist()
def get_rows(doc, source, col_config=None):
	"""Rows shown in the editor (unsaved document from the form)."""
	if isinstance(doc, str):
		doc = json.loads(doc)
	d = frappe.get_doc(doc)
	frappe.has_permission(d.doctype, "read", throw=True)
	cfg = parse(col_config)
	rows = [r for r in source_rows(d, source) if _keep(r, cfg)]
	out = []
	for r in rows:
		cells = {}
		for df in r.meta.fields:
			if df.fieldtype not in SKIP:
				cells[df.fieldname] = _cell(r, df.fieldname)
		out.append({"name": r.name, "idx": r.idx, "cells": cells})
	return {"rows": out, "child": rows[0].doctype if rows else None}
