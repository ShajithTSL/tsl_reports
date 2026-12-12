// TSL Reports – visual block editor
// Renders a report's block table as a document-style editor:
// cards, drag-to-reorder, inline editing, photo upload (multi-select & drag-drop),
// live HTML preview and on-demand PDF preview.
//
// Usage:  tsl_reports.mount_editor(frm, { field: "tr_blocks", html_field: "tr_editor", preview: true })

frappe.provide("tsl_reports");

(() => {
	if (tsl_reports.BlockEditor) return; // already loaded
	const CDT = "Technical Report Block";
	const UPLOAD_PRIVATE = 0; // 1 = upload photos as private files
	const GROUPED = ["Checklist Row", "Test Row", "Key-Value", "Table Row", "Options Row", "Image"];

	const TYPES = {
		"Heading":       { label: __("Heading"),     short: "H1",  color: "#1F3864" },
		"Sub Heading":   { label: __("Sub heading"), short: "H2",  color: "#2E5C8A" },
		"Text":          { label: __("Text"),        short: "Text", color: "#5A6B7B" },
		"Image":         { label: __("Photos"),      short: "Photo", color: "#16835C" },
		"Checklist Row": { label: __("Checklist"),   short: "Step", color: "#8A5A00" },
		"Test Row":      { label: __("Test result"), short: "Test", color: "#7A3E9D" },
		"Key-Value":     { label: __("2-column row"), short: "Row",  color: "#A23B5A" },
		"Table Row":     { label: __("Table (3–4 columns)"), short: "Table", color: "#B5651D" },
		"Options Row":   { label: __("Tick options"), short: "Ticks", color: "#2F7D4F" },
		"Data Table":    { label: __("Table from Evaluation Report"), short: "Data", color: "#0B6E99" },
		"Info Table":    { label: __("Info table"),  short: "Info",  color: "#0E7490" },
		"Spacer":        { label: __("Space"),       short: "Space", color: "#9AA5B1" },
		"Page Break":    { label: __("Page break"),  short: "Break", color: "#888" },
	};

	const esc = (s) => frappe.utils.escape_html(s == null ? "" : String(s));

	// ------------------------------------------------------------------ styles
	function inject_css() {
		if (document.getElementById("tre-css")) return;
		const css = `
.tre { --tre-blue:#1F4E79; }
.tre-toolbar { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:10px; }
.tre-toolbar .tre-sp { flex:1; }
.tre-layout.with-preview { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:16px; }
@media (max-width: 991px) { .tre-layout.with-preview { grid-template-columns:1fr; } }
.tre-preview { display:none; }
.tre-layout.with-preview .tre-preview { display:block; }
.tre-preview .tre-pv-frame { width:100%; height:78vh; border:1px solid var(--border-color); border-radius:8px; background:#e9ecef; position:sticky; top:80px; }
.tre-preview .tre-pv-status { font-size:11px; color:var(--text-muted); margin-bottom:4px; min-height:16px; }
.tre-list { min-height:40px; }
.tre-card { display:flex; gap:8px; align-items:flex-start; border:1px solid var(--border-color); border-radius:8px;
            padding:8px 8px 8px 6px; background:var(--card-bg, #fff); position:relative; }
.tre-card.tre-cont { border-top-left-radius:0; border-top-right-radius:0; margin-top:-1px; }
.tre-card.tre-has-next { border-bottom-left-radius:0; border-bottom-right-radius:0; }
.tre-card.selected { border-color:var(--primary, #2490ef); box-shadow:0 0 0 2px rgba(36,144,239,.18); z-index:1; }
.tre-card.drop-before { box-shadow:0 -3px 0 0 var(--primary, #2490ef); }
.tre-card.drop-after { box-shadow:0 3px 0 0 var(--primary, #2490ef); }
.tre-card.is-heading { background:var(--subtle-fg, #f8fafc); }
.tre-handle { cursor:grab; color:var(--text-muted); padding:4px 2px; user-select:none; font-size:14px; line-height:1; letter-spacing:-2px; }
.tre-badge { font-size:10px; font-weight:600; padding:2px 7px; border-radius:10px; color:#fff; white-space:nowrap; margin-top:4px; min-width:42px; text-align:center; }
.tre-body { flex:1; min-width:0; }
.tre-actions { display:flex; gap:1px; opacity:.25; transition:opacity .15s; }
.tre-card:hover .tre-actions, .tre-card.selected .tre-actions { opacity:1; }
.tre-actions button { border:none; background:none; padding:2px 6px; color:var(--text-muted); border-radius:4px; font-size:13px; }
.tre-actions button:hover { background:var(--control-bg, #f3f3f3); color:var(--text-color); }
.tre-actions button.danger:hover { color:#c0392b; }
.tre-in { width:100%; border:1px solid transparent; background:transparent; padding:4px 6px; border-radius:5px; outline:none; color:var(--text-color); }
.tre-in:hover { border-color:var(--border-color); }
.tre-in:focus { border-color:var(--primary, #2490ef); background:var(--control-bg, #f6f7f8); }
.tre-in::placeholder { color:var(--text-light, #aaa); }
.tre-h .tre-in { font-size:16px; font-weight:600; }
.tre-sh .tre-in { font-size:14px; font-weight:600; }
.tre-num { color:var(--text-muted); font-weight:600; margin-right:2px; white-space:nowrap; padding-top:5px; }
.tre-row { display:flex; gap:6px; align-items:center; }
.tre-row > .grow { flex:1; min-width:0; }
.tre-seg { display:inline-flex; border:1px solid var(--border-color); border-radius:6px; overflow:hidden; flex-shrink:0; }
.tre-seg button { border:none; background:transparent; font-size:11px; padding:3px 9px; color:var(--text-muted); }
.tre-seg button + button { border-left:1px solid var(--border-color); }
.tre-seg button.on { background:var(--tre-blue); color:#fff; }
.tre-seg button.on.bad { background:#c0392b; }
.tre-text-view { padding:4px 6px; border-radius:5px; cursor:text; min-height:28px; border:1px solid transparent; }
.tre-text-view:hover { border-color:var(--border-color); }
.tre-text-view ul, .tre-text-view ol { margin-bottom:0; padding-left:20px; }
.tre-text-view p:last-child { margin-bottom:0; }
.tre-ph { color:var(--text-light, #aaa); font-style:italic; }
.tre-text-edit .ql-editor { min-height:80px; }
.tre-text-done { margin-top:4px; }
.tre-img { display:flex; gap:10px; align-items:flex-start; }
.tre-thumb { width:132px; height:96px; border-radius:6px; flex-shrink:0; cursor:pointer; overflow:hidden; position:relative;
             background:var(--control-bg, #f3f3f3); display:flex; align-items:center; justify-content:center; color:var(--text-muted); font-size:11px; text-align:center; }
.tre-thumb img { width:100%; height:100%; object-fit:cover; }
.tre-thumb:hover::after { content:"${__("Replace")}"; position:absolute; inset:0; background:rgba(0,0,0,.45); color:#fff; display:flex; align-items:center; justify-content:center; font-size:12px; }
.tre-meta { font-size:11px; color:var(--text-muted); display:flex; gap:8px; align-items:center; margin-top:4px; flex-wrap:wrap; }
.tre-pb { border-top:2px dashed var(--border-color); margin:10px 0 6px; text-align:center; }
.tre-pb span { position:relative; top:-10px; background:var(--card-bg, #fff); padding:0 8px; font-size:11px; color:var(--text-muted); }
.tre-gap { height:8px; position:relative; }
.tre-gap .tre-plus { display:none; position:absolute; left:50%; top:-7px; transform:translateX(-50%); z-index:2;
                     border:1px solid var(--border-color); background:var(--card-bg, #fff); border-radius:10px; font-size:11px; padding:0 8px; line-height:18px; color:var(--text-muted); }
.tre-gap:hover .tre-plus { display:block; }
.tre-palette { display:flex; flex-wrap:wrap; gap:6px; padding:10px; border:1px dashed var(--border-color); border-radius:8px; margin:8px 0; background:var(--subtle-fg, #fafbfc); }
.tre-palette .tre-hint { width:100%; font-size:11px; color:var(--text-muted); }
.tre-palette button .dot { display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:5px; }
.tre.files-over .tre-list { outline:2px dashed var(--primary, #2490ef); outline-offset:4px; border-radius:8px; }
.tre-drophint { font-size:11px; color:var(--text-muted); text-align:center; margin-top:6px; }
.trp { border:1px solid var(--border-color); border-radius:10px; padding:16px 18px; background:var(--card-bg,#fff); }
.trp-title { font-weight:700; font-size:15px; }
.trp-sub { color:var(--text-muted); font-size:12px; margin:2px 0 12px; }
.trp-wiz { display:flex; align-items:center; gap:12px; border:1px solid var(--primary,#2490ef); background:rgba(36,144,239,.06); border-radius:10px; padding:10px 14px; margin-bottom:14px; cursor:pointer; }
.trp-wiz .ic { width:32px; height:32px; border-radius:8px; background:var(--primary,#2490ef); color:#fff; display:flex; align-items:center; justify-content:center; font-size:16px; flex-shrink:0; }
.trp-wiz b { display:block; } .trp-wiz small { color:var(--text-muted); }
.trp-wiz .btn { margin-left:auto; }
.trp-hd { display:flex; align-items:center; gap:8px; margin-bottom:4px; flex-wrap:wrap; }
.trp-hd .t { font-weight:600; } .trp-hd .c { color:var(--text-muted); font-size:11px; }
.trp-hd .trp-search { margin-left:auto; max-width:220px; height:26px; }
.trp-list { max-height:340px; overflow:auto; }
.trp-row { display:flex; align-items:center; gap:10px; padding:7px 8px; border-bottom:1px solid var(--border-color); cursor:pointer; border-radius:6px; }
.trp-row:hover { background:var(--subtle-fg,#f7f9fa); }
.trp-row .n { font-weight:500; } .trp-row .cu { color:var(--text-muted); font-size:11px; }
.trp-row .ty { font-size:10.5px; border-radius:9px; padding:1px 8px; background:#eef2f7; color:#1F4E79; white-space:nowrap; }
.trp-row .ty.w { background:#e7f4ec; color:#16835C; }
.trp-row .d { margin-left:auto; color:var(--text-muted); font-size:11px; white-space:nowrap; }
.trp-row .use { color:var(--primary,#2490ef); font-size:12px; font-weight:600; }
.trp-more { display:inline-block; margin-top:6px; font-size:12px; font-weight:600; color:var(--primary,#2490ef); }
.trp-none { color:var(--text-muted); padding:10px 8px; font-size:12px; }
@media (max-width:600px) { .trp-row .cu, .trp-row .d { display:none; } }
.tre-empty { text-align:center; padding:24px 10px; border:1px dashed var(--border-color); border-radius:10px; }
.tre-empty h5 { margin-bottom:4px; }
.tre-tpls { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-top:12px; }
.tre-tpl { border:1px solid var(--border-color); border-radius:8px; padding:10px 14px; background:var(--card-bg, #fff); cursor:pointer; text-align:left; min-width:200px; }
.tre-tpl:hover { border-color:var(--primary, #2490ef); }
.tre-tpl small { display:block; color:var(--text-muted); }
.tre-count { font-size:11px; color:var(--text-muted); }
.tre-sel { margin:5px 0 0 2px; width:14px; height:14px; flex-shrink:0; opacity:.35; cursor:pointer; }
.tre-card:hover .tre-sel, .tre-sel:checked { opacity:1; }
.tre-card.checked { background:rgba(36,144,239,.07); border-color:var(--primary,#2490ef); }
.tre-bulk { position:sticky; top:60px; z-index:5; display:flex; align-items:center; gap:10px; padding:7px 12px; margin-bottom:8px;
            background:#1F4E79; color:#fff; border-radius:8px; font-size:12px; box-shadow:0 2px 8px rgba(0,0,0,.15); }
.tre-bulk a { color:#cfe3ff; } .tre-bulk .sp { flex:1; }
.tre-boxnames { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:4px; font-size:11px; color:var(--text-muted); }
.tre-boxnames input { max-width:220px; border-color:var(--border-color); font-size:12px; }
.tre-thumbcol { display:flex; flex-direction:column; align-items:center; gap:3px; flex-shrink:0; }
.tre-rot { display:flex; gap:4px; }
.tre-rot button { border:1px solid var(--border-color); background:var(--card-bg,#fff); border-radius:6px; font-size:13px; line-height:1; padding:2px 10px; color:var(--text-muted); }
.tre-rot button:hover { color:var(--text-color); border-color:var(--primary,#2490ef); }
.tre-chips { display:flex; flex-wrap:wrap; gap:4px; margin:4px 0; }
.tre-chip { border:1px solid var(--border-color); background:var(--card-bg,#fff); border-radius:12px; font-size:11px; padding:2px 9px; color:var(--text-muted); }
.tre-chip.on { background:#2F7D4F; border-color:#2F7D4F; color:#fff; }
.tre-slno { display:inline-flex; align-items:center; gap:4px; margin:4px 0 0; font-size:11px; }
.tre-dt .tre-dt-bar { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:2px 0 6px; font-size:11px; color:var(--text-muted); }
.tre-dt select, .tre-dt .tre-dt-small { border:1px solid var(--border-color); border-radius:5px; background:var(--card-bg,#fff); font-size:11px; padding:2px 4px; height:24px; color:var(--text-color); }
.tre-dt .tre-dt-src { min-width:260px; max-width:100%; }
.tre-dt-cols { display:flex; flex-direction:column; gap:4px; margin-bottom:6px; }
.tre-dt-col { display:flex; gap:4px; align-items:center; }
.tre-dt-col .tre-dt-h { flex:1.3; min-width:90px; border:1px solid var(--border-color); border-radius:5px; font-size:12px; padding:2px 6px; height:24px; }
.tre-dt-col select { flex:1.2; min-width:110px; }
.tre-dt-col .tre-dt-o { flex:1.3; min-width:90px; }
.tre-dt-col button { border:none; background:none; color:var(--text-muted); padding:0 4px; }
.tre-dt-grid { width:100%; border-collapse:collapse; font-size:11px; margin-top:4px; }
.tre-dt-grid th { background:var(--tre-blue); color:#fff; padding:3px 6px; font-weight:600; text-align:left; }
.tre-dt-grid td { border:1px solid var(--border-color); padding:2px 5px; vertical-align:middle; }
.tre-dt-grid td input { width:100%; border:none; background:transparent; font-size:11px; outline:none; }
.tre-dt-grid .tre-seg button { padding:2px 6px; font-size:10px; }
.tre-dt-note { font-size:11px; color:var(--text-muted); margin-top:4px; }
.tre-info table { width:100%; border-collapse:collapse; font-size:12px; }
.tre-info th, .tre-info td { border:1px solid var(--border-color); padding:3px 6px; text-align:left; }
.tre-info th { width:38%; background:var(--subtle-fg, #f7f9fa); font-weight:600; }
.tre-info td, .tre-info th { padding:1px 4px; vertical-align:middle; }
.tre-info td.act { width:28px; border:none; }
.tre-info tr.sep td { border:none; border-top:2px solid var(--border-color); padding:0; height:4px; }
.tre-info .tre-in { padding:3px 4px; }
.tre-info .form-control { height:26px; padding:2px 6px; font-size:12px; }
.tre-gap.tight { height:0; }
.tre-gap.tight .tre-plus { top:-9px; }
@media (max-width: 600px) {
  .tre-card { flex-wrap:wrap; }
  .tre-body { order:3; flex-basis:100%; }
  .tre-actions { margin-left:auto; opacity:1; }
  .tre-row { flex-wrap:wrap; }
  .tre-row > .grow { flex-basis:100%; }
  .tre-img { flex-direction:column; }
  .tre-thumb { width:100%; height:180px; }
}
`;
		const el = document.createElement("style");
		el.id = "tre-css";
		el.textContent = css;
		document.head.appendChild(el);
	}

	// ------------------------------------------------------------------ editor
	class BlockEditor {
		constructor(frm, opts) {
			this.frm = frm;
			this.field = opts.field;
			this.html_field = opts.html_field;
			this.preview_enabled = !!opts.preview;
			this.template_picker = !!opts.template_picker;
			this.on_load_template = opts.on_load_template; // (frm, template_name, mode)
			this.on_choose_template = opts.on_choose_template; // (frm)
			this.on_wizard = opts.on_wizard; // (frm) – opens the Quick Report Wizard
			this.selected = null; // row name
			this.checked = new Set(); // rows ticked for bulk actions
			this._last_check = null; // for shift-click range selection
			this.palette_at = null; // index where the inline palette is open
			this.editing_text = null; // row name with open text editor
			this.show_preview = false;
			try { this.show_preview = this.preview_enabled && localStorage.getItem("tre-preview") === "1"; } catch (e) { /* ignore */ }
			inject_css();
		}

		get wrapper() { return this.frm.fields_dict[this.html_field].$wrapper; }
		rows() { return this.frm.doc[this.field] || []; }
		row(name) { return this.rows().find((r) => r.name === name); }

		// --------------------------------------------------------- render
		render() {
			const $w = this.wrapper.empty();
			this.$root = $(`<div class="tre"></div>`).appendTo($w);
			this.render_toolbar();
			this.$layout = $(`<div class="tre-layout ${this.show_preview ? "with-preview" : ""}">
				<div class="tre-main"><div class="tre-list"></div><div class="tre-bottom"></div></div>
				<div class="tre-preview"><div class="tre-pv-status"></div><iframe class="tre-pv-frame"></iframe></div>
			</div>`).appendTo(this.$root);
			this.$list = this.$layout.find(".tre-list");
			this.render_list();
			this.bind_file_drop();
			if (this.show_preview) this.refresh_preview(true);
		}

		render_toolbar() {
			const n = this.rows().length;
			const $t = $(`<div class="tre-toolbar"></div>`).appendTo(this.$root);
			const btn = (label, cls, fn, title) => $(`<button class="btn btn-xs ${cls}" title="${esc(title || "")}">${label}</button>`)
				.appendTo($t).on("click", (e) => { e.preventDefault(); fn(); });

			if (this.template_picker && this.on_choose_template) btn(__("Load Template"), "btn-default", () => this.on_choose_template(this.frm));
			btn(`+ ${__("Add Photos")}`, "btn-default", () => this.pick_photos(this.insert_index()), __("Select several photos at once"));
			if (this.has_type("Checklist Row")) btn(__("All steps Done"), "btn-default", () => this.fill_status("Checklist Row", "Done"), __("Marks every checklist step without a status as Done"));
			if (this.has_type("Test Row")) {
				const ok = this.labels("Test Row", this.rows().find((x) => x.block_type === "Test Row" && x.status_labels))[0];
				btn(__("All tests {0}", [ok]), "btn-default", () => this.fill_status("Test Row", "Pass"), __("Marks every test without a result as {0}", [ok]));
			}
			$(`<span class="tre-sp"></span><span class="tre-count">${n} ${n === 1 ? __("block") : __("blocks")}</span>`).appendTo($t);
			if (this.preview_enabled) {
				btn(this.show_preview ? __("Hide Preview") : __("Live Preview"), this.show_preview ? "btn-primary" : "btn-default", () => this.toggle_preview());
				btn(__("PDF Preview"), "btn-default", () => this.pdf_preview(), __("Shows the exact PDF, including unsaved changes"));
			}
		}

		info_rows() {
			// rows of the report-details table: report fields (by common names) + Extra Header Info
			const doc = this.frm.doc, out = [];
			const meta = frappe.get_meta ? frappe.get_meta(doc.doctype) : null;
			const getdf = (fn) => (meta && (meta.fields || []).find((f) => f.fieldname === fn)) || (this.frm.fields_dict[fn] || {}).df;
			const pick = (label, cands) => {
				const fn = cands.find((c) => doc[c]) || cands.find((c) => getdf(c));
				if (!fn) return;
				const df = getdf(fn);
				if (!df) return;
				out.push({ kind: "field", label: df.label || label, field: fn, df });
			};
			pick("Report No.", ["report_no", "report_number", "tr_report_no"]);
			pick("Reference / Job No.", ["job_no", "job_number", "reference_no", "reference", "job_card", "work_order"]);
			pick("Date Received", ["date_received", "received_date", "receiving_date"]);
			pick("Report Date", ["report_date", "inspection_date", "posting_date", "date"]);
			pick("Client Name", ["customer_name", "client_name", "customer", "client"]);
			pick("Equipment Type", ["equipment_type", "equipment", "item_group"]);
			pick("Manufacturer", ["manufacturer", "make", "brand"]);
			pick("Model / Part No.", ["model", "model_no", "model_number", "part_no", "item_code"]);
			pick("Serial No.", ["serial_no", "serial_number", "serial_nos"]);
			(doc.tr_extra_fields || []).forEach((r) => out.push({ kind: "extra", label: r.label, row: r }));
			return out;
		}

		render_info($b) {
			// editable report-details table: report fields write to the form, extra rows to Extra Header Info
			const frm = this.frm;
			const strip = (v) => $("<div>").html(v == null ? "" : String(v)).text().trim();
			const $w = $(`<div class="tre-info">
				<div class="tre-meta" style="margin:0 0 4px">${__("Report details table – prints here instead of at the top. Edit values directly; rows below the line are Extra Header Info.")}</div>
				<table></table>
				<button class="btn btn-xs btn-default tre-info-add" style="margin-top:4px">+ ${__("Add row")}</button></div>`).appendTo($b);
			const $t = $w.find("table");
			const changed = () => { frm.dirty(); if (this.show_preview) this.refresh_preview(); };
			let sep = false;
			this.info_rows().forEach((it) => {
				if (it.kind === "extra" && !sep) { sep = true; $t.append(`<tr class="sep"><td colspan="3"></td></tr>`); }
				const $tr = $(`<tr><th></th><td></td><td class="act"></td></tr>`).appendTo($t);
				if (it.kind === "field") {
					$tr.find("th").text(it.label);
					const ft = ["Text Editor", "Small Text", "Text", "Long Text", "HTML Editor"].includes(it.df.fieldtype) ? "Data" : it.df.fieldtype;
					if (["Date", "Link", "Select", "Datetime"].includes(ft) && frappe.ui.form.make_control) {
						const c = frappe.ui.form.make_control({
							df: { fieldtype: ft, options: it.df.options, fieldname: "tre_info_" + it.field, label: "" },
							parent: $tr.find("td").first(), render_input: true, only_input: true,
						});
						c.set_value(frm.doc[it.field] || "");
						c.df.change = () => { const v = c.get_value(); if (v !== frm.doc[it.field]) frm.set_value(it.field, v).then(changed); };
					} else {
						const $i = $(`<input class="tre-in">`).val(strip(frm.doc[it.field])).appendTo($tr.find("td").first());
						$i.on("change", () => frm.set_value(it.field, $i.val()).then(changed));
					}
				} else {
					const r = it.row;
					const $l = $(`<input class="tre-in" placeholder="${__("Label")}">`).val(r.label || "").appendTo($tr.find("th"));
					const $v = $(`<input class="tre-in" placeholder="${__("Value")}">`).val(strip(r.value)).appendTo($tr.find("td").first());
					$l.on("input", () => { r.label = $l.val(); changed(); });
					$v.on("input", () => { r.value = $v.val(); r.auto_filled = 0; changed(); });
					$l.add($v).on("change", () => frm.refresh_field("tr_extra_fields"));
					$(`<button class="btn btn-link btn-xs text-muted" title="${__("Remove")}">✕</button>`).appendTo($tr.find(".act"))
						.on("click", (e) => {
							e.preventDefault();
							frappe.model.clear_doc(r.doctype, r.name);
							frm.doc.tr_extra_fields = (frm.doc.tr_extra_fields || []).filter((x) => x.name !== r.name);
							frm.refresh_field("tr_extra_fields");
							changed();
							this.render_list();
						});
				}
			});
			$w.find(".tre-info-add").on("click", (e) => {
				e.preventDefault();
				frm.add_child("tr_extra_fields", { label: "", value: "" });
				frm.refresh_field("tr_extra_fields");
				changed();
				this.render_list();
				this.$list.find(".tre-info tr:last th input").trigger("focus");
			});
		}

		box_names(r, type) {
			// "Box names" for this table (first row): e.g. OK, Faulty, N/A – buttons update as you type
			const order = type === "Test Row" ? "Pass, Fail, N/A" : "Done, N/A";
			const def = (type === "Test Row" ? tsl_reports.label_defaults.test : tsl_reports.label_defaults.check).join(", ");
			const $w = $(`<div class="tre-boxnames">
				<span>${__("Box names for this table")}:</span>
				<input class="tre-in" data-field="status_labels" placeholder="${esc(def)}">
				<span class="tre-ph">${__("in the order {0} · empty = {1}", [order, def])}</span></div>`);
			const $i = $w.find("input").val(r.status_labels || "");
			const apply = () => {
				const card = $w.closest(".tre-card");
				const names = this.labels(type, r);
				// relabel the buttons of every row of this table without a full re-render
				let $c = card;
				while ($c.length) {
					$c.find(".tre-seg").first().find("button").each((i, btn) => { if (names[i]) btn.textContent = names[i]; });
					$c = $c.next(".tre-gap").next(".tre-card.tre-cont");
				}
			};
			$i.on("input", () => { this.set(r, "status_labels", $i.val()); apply(); });
			$i.on("change", () => this.render_toolbar_only());
			return $w;
		}

		labels(type, head) {
			// printed names of the result boxes: first row of the table, else TSL Report Settings, else built-in
			const own = ((head && head.status_labels) || "").split(",").map((x) => x.trim()).filter(Boolean);
			if (own.length) return own;
			return type === "Test Row" ? tsl_reports.label_defaults.test : tsl_reports.label_defaults.check;
		}

		has_type(t) { return this.rows().some((r) => r.block_type === t); }

		render_list() {
			const rows = this.rows();
			const $l = this.$list.empty();
			this.$layout.find(".tre-bottom").empty();
			// forget ticks of rows that no longer exist
			this.checked.forEach((n) => { if (!rows.some((x) => x.name === n)) this.checked.delete(n); });
			if (this.checked.size) this.render_bulk_bar($l);

			if (!rows.length) {
				this.render_empty($l);
				this.render_palette(this.$layout.find(".tre-bottom"), 0, __("Or add your first block:"));
				return;
			}

			// numbering like the PDF
			let h = 0, s = 0;
			const nums = {};
			rows.forEach((r) => {
				if (r.block_type === "Heading" && !r.no_number) { h++; s = 0; nums[r.name] = `${h}.`; }
				if (r.block_type === "Sub Heading" && !r.no_number) { s++; nums[r.name] = `${h}.${s}`; }
			});

			let fig = 0;
			let head = null;
			rows.forEach((r, i) => {
				if (r.block_type === "Image" && r.image) fig++;
				const prev = rows[i - 1], next = rows[i + 1];
				const cont = prev && GROUPED.includes(r.block_type) && prev.block_type === r.block_type;
				this.render_gap($l, i, cont);
				const has_next = next && GROUPED.includes(r.block_type) && next.block_type === r.block_type;
				if (!cont) head = r;
				const $c = this.render_card(r, i, { num: nums[r.name], fig, cont, has_next, first_of_group: !cont, head });
				$l.append($c);
			});
			this.render_gap($l, rows.length);

			const sel = this.selected && this.row(this.selected);
			const hint = sel ? __("New blocks are added after the selected block") : __("New blocks are added at the end");
			this.render_palette(this.$layout.find(".tre-bottom"), this.insert_index(), hint);
			$(`<div class="tre-drophint">${__("Tip: drag photos from your computer straight onto the blocks. Drag ⋮⋮ to reorder.")}</div>`)
				.appendTo(this.$layout.find(".tre-bottom"));
		}

		render_empty($l) {
			// Empty report: Quick Report Wizard + the 5 latest templates (the user's own, else Administrator's)
			const $e = $(`<div class="trp">
				<div class="trp-title">${__("Start this report")}</div>
				<div class="trp-sub">${this.template_picker ? __("Pick a template, or let the wizard write it with tick boxes.") : __("Add blocks below.")}</div>
			</div>`).appendTo($l);
			if (this.on_wizard) {
				$(`<div class="trp-wiz"><div class="ic">✨</div>
					<div><b>${__("Quick Report Wizard")}</b><small>${__("Tick findings, add photos, done")}</small></div>
					<button class="btn btn-primary btn-xs">${__("Start")}</button></div>`)
					.appendTo($e).on("click", () => this.on_wizard(this.frm));
			}
			if (!this.template_picker) return;

			const $hd = $(`<div class="trp-hd"><span class="t"></span><span class="c"></span>
				<input class="trp-search form-control input-xs" placeholder="${__("Search templates…")}"></div>`).appendTo($e);
			const $list = $(`<div class="trp-list"></div>`).appendTo($e);
			const $more = $(`<a class="trp-more" href="#"></a>`).appendTo($e);
			const when = (d) => {
				try { return (window.comment_when ? $("<div>").html(comment_when(d)).text() : (window.prettyDate ? prettyDate(d) : String(d).slice(0, 10))) || ""; }
				catch (e) { return String(d || "").slice(0, 10); }
			};
			const state = { all: false, q: "" };
			const load = () => {
				Promise.resolve(frappe.call({
					method: "tsl_reports.api.get_template_list",
					args: { search: state.q, show_all: state.all ? 1 : 0, limit: 5 },
				})).then((r) => {
					r = r || {};
					const m = r.message || { items: [], total_scope: 0, total_all: 0 };
					const title = state.q ? __("Search results") : state.all ? __("All templates")
						: m.scope === "mine" ? __("My templates") : __("Company templates");
					$hd.find(".t").text(title);
					$hd.find(".c").text(state.q || state.all ? `${m.items.length}` : __("{0} of {1} · last updated first", [m.items.length, m.total_scope]));
					$list.empty();
					if (!m.items.length) $list.append(`<div class="trp-none">${state.q ? __("No template matches “{0}”", [esc(state.q)]) : __("No templates yet")}</div>`);
					m.items.forEach((t) => {
						const wc = /completion/i.test(t.report_type || "");
						$(`<div class="trp-row">
							<span class="n">${esc(t.name)}</span>
							<span class="ty ${wc ? "w" : ""}">${esc(__((t.report_type || "").replace(" Report", "")))}</span>
							${t.customer ? `<span class="cu">${esc(t.customer)}</span>` : ""}
							<span class="d">${esc(when(t.modified))}</span>
							<span class="use">${__("Use")}</span></div>`)
							.appendTo($list)
							.on("click", () => this.on_load_template && this.on_load_template(this.frm, t.name, "Replace"));
					});
					if (state.q) $more.hide();
					else if (state.all) $more.show().text(__("Show fewer ▴"));
					else if (m.total_all > m.items.length) $more.show().text(__("Show all {0} templates ▾", [m.total_all]));
					else $more.hide();
				});
			};
			$more.on("click", (e) => { e.preventDefault(); state.all = !state.all; load(); });
			$hd.find(".trp-search").on("input", frappe.utils.debounce((e) => { state.q = e.target.value.trim(); load(); }, 250));
			load();
		}

		render_gap($l, index, tight) {
			if (this.palette_at === index) {
				const $p = $(`<div></div>`).appendTo($l);
				this.render_palette($p, index, __("Insert here:"), true);
				return;
			}
			const $g = $(`<div class="tre-gap${tight ? " tight" : ""}"><span class="tre-plus">+ ${__("insert")}</span></div>`).appendTo($l);
			$g.find(".tre-plus").on("click", () => { this.palette_at = index; this.render_list(); });
		}

		render_palette($p, index, hint, closable) {
			const $pal = $(`<div class="tre-palette"><div class="tre-hint">${esc(hint)}</div></div>`).appendTo($p);
			Object.entries(TYPES).forEach(([t, d]) => {
				$(`<button class="btn btn-default btn-xs"><span class="dot" style="background:${d.color}"></span>${esc(d.label)}</button>`)
					.appendTo($pal).on("click", (e) => {
						e.preventDefault();
						this.palette_at = null;
						if (t === "Image") return this.pick_photos(index);
						const row = this.add(t, index);
						this.select(row.name, true);
					});
			});
			if (closable) {
				$(`<button class="btn btn-link btn-xs">${__("Cancel")}</button>`).appendTo($pal)
					.on("click", (e) => { e.preventDefault(); this.palette_at = null; this.render_list(); });
			}
		}

		// --------------------------------------------------------- cards
		render_card(r, i, ctx) {
			const d = TYPES[r.block_type] || TYPES.Text;
			const classes = ["tre-card"];
			if (ctx.cont) classes.push("tre-cont");
			if (ctx.has_next) classes.push("tre-has-next");
			if (this.selected === r.name) classes.push("selected");
			if (["Heading", "Sub Heading"].includes(r.block_type)) classes.push("is-heading");

			const $c = $(`<div class="${classes.join(" ")}" data-name="${esc(r.name)}">
				<input type="checkbox" class="tre-sel" title="${__("Select (Shift-click to select a range)")}" ${this.checked.has(r.name) ? "checked" : ""}>
				<div class="tre-handle" draggable="true" title="${__("Drag to reorder")}">⋮⋮</div>
				<div class="tre-badge" style="background:${d.color}">${esc(d.short)}</div>
				<div class="tre-body"></div>
				<div class="tre-actions">
					<button data-act="up" title="${__("Move up")}">↑</button>
					<button data-act="down" title="${__("Move down")}">↓</button>
					<button data-act="dup" title="${__("Duplicate")}">⧉</button>
					<button data-act="del" class="danger" title="${__("Delete")}">✕</button>
				</div></div>`);
			const $b = $c.find(".tre-body");

			const input = (field, placeholder, cls = "") => {
				const $i = $(`<input class="tre-in ${cls}" data-field="${field}" placeholder="${esc(placeholder)}">`).val(r[field] || "");
				$i.on("input", () => this.set(r, field, $i.val()));
				return $i;
			};
			const seg = (options, bad, labels) => {
				const $s = $(`<div class="tre-seg"></div>`);
				options.forEach((o, i) => {
					$(`<button class="${r.status === o ? "on" : ""} ${o === bad ? "bad" : ""}">${esc((labels && labels[i]) || __(o))}</button>`).appendTo($s)
						.on("click", (e) => {
							e.preventDefault();
							const v = r.status === o ? "" : o;
							this.set(r, "status", v);
							$s.find("button").removeClass("on");
							if (v) $(e.currentTarget).addClass("on");
						});
				});
				return $s;
			};

			switch (r.block_type) {
				case "Heading":
				case "Sub Heading": {
					const $row = $(`<div class="tre-row ${r.block_type === "Heading" ? "tre-h" : "tre-sh"}"></div>`).appendTo($b);
					if (ctx.num) $row.append(`<span class="tre-num">${ctx.num}</span>`);
					$row.append($(`<div class="grow"></div>`).append(input("title", r.block_type === "Heading" ? __("Section heading, e.g. Inspection Findings") : __("Sub heading"))));
					const $no = $(`<label class="tre-meta" style="margin:0"><input type="checkbox" ${r.no_number ? "checked" : ""}> ${__("no number")}</label>`).appendTo($row);
					$no.find("input").on("change", (e) => { this.set(r, "no_number", e.target.checked ? 1 : 0); this.render_list(); });
					const $br = $(`<label class="tre-meta" style="margin:0" title="${__("Unticked: this section stays together on one page")}"><input type="checkbox" ${r.allow_break ? "checked" : ""}> ${__("page break")}</label>`).appendTo($row);
					$br.find("input").on("change", (e) => this.set(r, "allow_break", e.target.checked ? 1 : 0));
					break;
				}
				case "Text":
					this.render_text($b, r);
					break;
				case "Checklist Row": {
					const $row = $(`<div class="tre-row"></div>`).appendTo($b);
					$row.append($(`<div class="grow"></div>`).append(input("title", __("Step performed"))));
					$row.append(seg(["Done", "N/A"], null, this.labels("Checklist Row", ctx.head)));
					if (ctx.first_of_group) $b.append(this.box_names(r, "Checklist Row"));
					$b.append(input("value", __("Notes / observations (optional)"), "small"));
					break;
				}
				case "Test Row": {
					const $row = $(`<div class="tre-row"></div>`).appendTo($b);
					$row.append($(`<div class="grow"></div>`).append(input("title", __("Test / verification"))));
					$row.append(seg(["Pass", "Fail", "N/A"], "Fail", this.labels("Test Row", ctx.head)));
					const $r2 = $(`<div class="tre-row"></div>`).appendTo($b);
					$r2.append($(`<div class="grow"></div>`).append(input("expected", __("Expected result"), "small")));
					$r2.append($(`<div class="grow"></div>`).append(input("value", __("Actual reading"), "small")));
					if (ctx.first_of_group) $b.append(this.box_names(r, "Test Row"));
					break;
				}
				case "Key-Value": {
					const $row = $(`<div class="tre-row"></div>`).appendTo($b);
					$row.append($(`<div class="grow"></div>`).append(input("title", __("Item"))));
					$row.append($(`<div class="grow"></div>`).append(input("value", __("Details"))));
					if (ctx.first_of_group) $b.append(input("col_labels", __("Column headers (optional), e.g. Component, Inspection Type"), "small"));
					break;
				}
				case "Options Row": {
					const split = (v) => (v || "").replace(/\n/g, ",").split(",").map((x) => x.trim()).filter(Boolean);
					$b.append($(`<div class="tre-row"></div>`).append($(`<div class="grow"></div>`).append(input("title", __("Item, e.g. General Appearance")))));
					const $chips = $(`<div class="tre-chips"></div>`).appendTo($b);
					const draw = () => {
						$chips.empty();
						const picked = split(r.value).map((x) => x.toLowerCase());
						split(r.choices).forEach((o) => {
							const on = picked.includes(o.toLowerCase());
							$(`<button class="tre-chip ${on ? "on" : ""}">${on ? "☑" : "☐"} ${esc(o)}</button>`).appendTo($chips)
								.on("click", (e) => {
									e.preventDefault();
									const cur = split(r.value);
									const i = cur.findIndex((x) => x.toLowerCase() === o.toLowerCase());
									if (i >= 0) cur.splice(i, 1); else cur.push(o);
									this.set(r, "value", cur.join(", "));
									draw();
								});
						});
						if (!split(r.choices).length) $chips.append(`<span class="tre-ph">${__("Type the options below")}</span>`);
					};
					draw();
					const $c = $(`<input class="tre-in small" placeholder="${__("Options, comma separated – e.g. Clean, Corroded, Dirty, Dust")}">`).val(r.choices || "");
					$c.on("input", () => { this.set(r, "choices", $c.val()); draw(); });
					$b.append($c);
					if (ctx.first_of_group) $b.append(input("col_labels", __("Column headers (optional), e.g. Cosmetic Appearance, Status"), "small"));
					break;
				}
				case "Table Row": {
					const labels = (ctx.head.col_labels || "").split(",").map((x) => x.trim()).filter(Boolean);
					const n = labels.length ? Math.min(4, Math.max(2, labels.length)) : 3;
					if (ctx.first_of_group) {
						const $h = $(`<input class="tre-in small" data-field="col_labels" placeholder="${__("Column headers, comma separated – e.g. Description, Model, Calibration Date")}">`)
							.val(r.col_labels || "");
						$h.on("input", () => this.set(r, "col_labels", $h.val()));
						$h.on("change", () => this.render_list()); // column count may change
						$b.append($(`<div class="tre-meta" style="margin:0 0 4px">${__("Columns")}: </div>`).append($h));
					}
					const $row = $(`<div class="tre-row"></div>`).appendTo($b);
					["title", "value", "expected", "col4"].slice(0, n).forEach((f, i) => {
						$row.append($(`<div class="grow"></div>`).append(input(f, labels[i] || __("Column {0}", [i + 1]))));
					});
					break;
				}
				case "Image":
					this.render_image($b, r, ctx);
					break;
				case "Info Table":
					this.render_info($b);
					break;
				case "Data Table":
					this.render_data_table($b, r);
					break;
				case "Spacer": {
					const size = r.image_height || "Medium";
					const $m = $(`<div class="tre-meta" style="margin:4px 0 0">${__("Empty space")}: </div>`).appendTo($b);
					const $sg = $(`<div class="tre-seg"></div>`).appendTo($m);
					[["Small", "4 mm"], ["Medium", "8 mm"], ["Large", "15 mm"]].forEach(([k, l]) => $(`<button class="${size === k ? "on" : ""}">${l}</button>`).appendTo($sg)
						.on("click", (e) => { e.preventDefault(); this.set(r, "image_height", k); this.render_list(); }));
					break;
				}
				case "Page Break":
					$b.append(`<div class="tre-pb"><span>${__("Page break – next block starts on a new page")}</span></div>`);
					break;
			}

			// "Sl. No" column – set on the first row, applied to the whole table
			if (ctx.first_of_group && ["Key-Value", "Table Row", "Options Row", "Checklist Row", "Test Row"].includes(r.block_type)) {
				const $sl = $(`<label class="tre-meta tre-slno"><input type="checkbox" ${r.sl_no ? "checked" : ""}> ${__("Show Sl. No column")}</label>`).appendTo($b);
				$sl.find("input").on("change", (e) => this.set_group(r, "sl_no", e.target.checked ? 1 : 0));
			}

			// keyboard: Enter in a table row adds another row of the same type
			$b.on("keydown", "input.tre-in", (e) => {
				if (e.key !== "Enter") return;
				e.preventDefault();
				if (["status_labels", "col_labels", "choices"].includes(e.currentTarget.dataset.field)) {
					e.currentTarget.blur(); // just apply the setting
					return;
				}
				const t = r.block_type;
				const idx = this.rows().indexOf(r) + 1;
				if (["Checklist Row", "Test Row", "Key-Value", "Table Row", "Options Row"].includes(t)) {
					const nr = this.add(t, idx);
					this.select(nr.name, true);
				} else if (t === "Heading" || t === "Sub Heading") {
					const nr = this.add("Text", idx);
					this.editing_text = nr.name;
					this.select(nr.name, false);
				} else if (t === "Image") {
					const next = this.rows()[idx];
					if (next) this.select(next.name, true);
				}
			});

			$c.on("mousedown", (e) => {
				if (this.selected !== r.name) {
					this.selected = r.name;
					this.$list.find(".tre-card.selected").removeClass("selected");
					$c.addClass("selected");
					const $hint = this.$layout.find(".tre-bottom .tre-hint");
					$hint.text(__("New blocks are added after the selected block"));
				}
			});
			$c.find(".tre-actions button").on("click", (e) => {
				e.preventDefault();
				const act = $(e.currentTarget).data("act");
				const idx = this.rows().indexOf(r);
				if (act === "up") this.move(idx, idx - 1);
				if (act === "down") this.move(idx, idx + 1);
				if (act === "dup") this.duplicate(r);
				if (act === "del") this.remove(r);
			});
			if (this.checked.has(r.name)) $c.addClass("checked");
			$c.find(".tre-sel").on("click", (e) => {
				e.stopPropagation();
				const rows = this.rows();
				const on = e.currentTarget.checked;
				let names = [r.name];
				if (e.shiftKey && this._last_check) {
					const a = rows.findIndex((x) => x.name === this._last_check), b = rows.indexOf(r);
					if (a >= 0) names = rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.name);
				}
				names.forEach((n) => (on ? this.checked.add(n) : this.checked.delete(n)));
				this._last_check = r.name;
				this.render_list();
			});
			this.bind_drag($c, r);
			return $c;
		}

		render_text($b, r) {
			if (this.editing_text === r.name) {
				const $ed = $(`<div class="tre-text-edit"></div>`).appendTo($b);
				const ctrl = frappe.ui.form.make_control({
					df: { fieldtype: "Text Editor", fieldname: `tre_${r.name}`, label: "" },
					parent: $ed, render_input: true, only_input: true,
				});
				ctrl.set_value(r.content || "");
				const sync = () => this.set(r, "content", ctrl.get_value());
				const hook = () => {
					if (ctrl.quill) {
						ctrl.quill.on("text-change", frappe.utils.debounce(sync, 300));
						ctrl.quill.focus();
					} else {
						setTimeout(hook, 100);
					}
				};
				hook();
				$(`<button class="btn btn-xs btn-primary tre-text-done">${__("Done")}</button>`).appendTo($b)
					.on("click", (e) => { e.preventDefault(); sync(); this.editing_text = null; this.render_list(); });
				return;
			}
			const html = (r.content || "").replace(/<p><br><\/p>/g, "").trim();
			const $v = $(`<div class="tre-text-view"></div>`).appendTo($b);
			if (html && $("<div>").html(html).text().trim()) $v.html(html);
			else $v.html(`<span class="tre-ph">${__("Click to write text or bullet points…")}</span>`);
			$v.on("click", () => { this.editing_text = r.name; this.selected = r.name; this.render_list(); });
		}

		render_image($b, r, ctx) {
			const $wrap = $(`<div class="tre-img"></div>`).appendTo($b);
			const $col = $(`<div class="tre-thumbcol"></div>`).appendTo($wrap);
			const $th = $(`<div class="tre-thumb">${r.image ? `<img src="${esc(r.image)}">` : __("Click to add photo")}</div>`).appendTo($col);
			$th.on("click", () => this.pick_photos(null, r));
			if (r.image) {
				const $rot = $(`<div class="tre-rot">
					<button data-d="270" title="${__("Rotate left")}">⟲</button>
					<button data-d="90" title="${__("Rotate right")}">⟳</button></div>`).appendTo($col);
				$rot.find("button").on("click", (e) => { e.preventDefault(); e.stopPropagation(); this.rotate(r, e.currentTarget.dataset.d); });
			}
			const $right = $(`<div class="grow" style="flex:1;min-width:0"></div>`).appendTo($wrap);
			const $cap = $(`<input class="tre-in" data-field="title" placeholder="${__("Caption, e.g. Fan supply board (full view)")}">`).val(r.title || "");
			$cap.on("input", () => this.set(r, "title", $cap.val()));
			$right.append($cap);
			const $meta = $(`<div class="tre-meta"></div>`).appendTo($right);
			if (r.image) $meta.append(`<span>${__("Fig.")} ${ctx.fig}</span>`);
			if (ctx.first_of_group) {
				const cols = String(r.columns || "2");
				const $s = $(`<span>${__("Photos per row")}: </span>`).appendTo($meta);
				const $seg = $(`<div class="tre-seg"></div>`).appendTo($s);
				["1", "2", "3"].forEach((c) => $(`<button class="${cols === c ? "on" : ""}">${c}</button>`).appendTo($seg)
					.on("click", (e) => { e.preventDefault(); this.set_group(r, "columns", c); this.render_list(); }));
				const size = r.image_height || "Medium";
				const $z = $(`<span>${__("Size")}: </span>`).appendTo($meta);
				const $seg2 = $(`<div class="tre-seg"></div>`).appendTo($z);
				["Small", "Medium", "Large"].forEach((c) => $(`<button class="${size === c ? "on" : ""}">${__(c)}</button>`).appendTo($seg2)
					.on("click", (e) => { e.preventDefault(); this.set_group(r, "image_height", c); this.render_list(); }));
			}
			if (!r.image) $meta.append(`<span class="tre-ph">${__("No photo yet – this block is skipped when printing")}</span>`);
			// optional: take the photo from a field of the report / job document when the template loads
			const $src = $(`<div class="tre-meta"><span>${__("Take photo from field")}:</span></div>`).appendTo($right);
			const $in = $(`<input class="tre-in small" style="max-width:240px" placeholder="${__("e.g. image or job.image")}">`).val(r.image_from || "").appendTo($src);
			$in.on("input", () => this.set(r, "image_from", $in.val().trim()));
		}

		// --------------------------------------------------------- table from a linked document
		dt_cfg(r) {
			this._dtcfg = this._dtcfg || {};
			const c = this._dtcfg[r.name];
			if (c && c.__raw === (r.col_config || "")) return c;
			let cfg = {};
			try { cfg = JSON.parse(r.col_config || "{}") || {}; } catch (e) { cfg = {}; }
			cfg.cols = Array.isArray(cfg.cols) ? cfg.cols : [];
			cfg.vals = cfg.vals || {};
			Object.defineProperty(cfg, "__raw", { value: r.col_config || "", writable: true, enumerable: false });
			this._dtcfg[r.name] = cfg;
			return cfg;
		}

		dt_save(r, cfg) {
			const json = JSON.stringify(cfg);
			cfg.__raw = json;
			this.set(r, "col_config", json);
		}

		dt_sources() {
			const key = `${this.frm.doctype}|${this.frm.doc.tr_source_doctype || ""}`;
			tsl_reports._dt_src = tsl_reports._dt_src || {};
			if (!tsl_reports._dt_src[key]) {
				tsl_reports._dt_src[key] = frappe.call({
					method: "tsl_reports.data_table.get_sources",
					args: { doctype: this.frm.doctype, job_doctype: this.frm.doc.tr_source_doctype || null },
				}).then((m) => (m && m.message) || []).catch(() => []);
			}
			return tsl_reports._dt_src[key];
		}

		render_data_table($b, r) {
			const cfg = this.dt_cfg(r);
			const uid = () => Math.random().toString(36).slice(2, 8);
			const $w = $(`<div class="tre-dt">
				<div class="tre-dt-bar"><span>${__("Rows from")}</span><select class="tre-dt-src"><option value="">${__("Loading…")}</option></select>
					<button class="btn btn-xs btn-default tre-dt-reload" title="${__("Fetch the rows again")}">↻</button></div>
				<div class="tre-dt-cols"></div>
				<div class="tre-dt-bar tre-dt-add">${__("Add column")}:
					<button class="btn btn-xs btn-default" data-k="field">+ ${__("Field")}</button>
					<button class="btn btn-xs btn-default" data-k="text">+ ${__("Custom text")}</button>
					<button class="btn btn-xs btn-default" data-k="choice">+ ${__("Choices (tick boxes)")}</button></div>
				<div class="tre-dt-bar">
					<label style="margin:0;display:inline-flex;gap:4px;align-items:center"><input type="checkbox" class="tre-dt-sl" ${r.sl_no ? "checked" : ""}> ${__("Show Sl. No column")}</label>
					<span style="margin-left:10px">${__("Only rows where")}</span><select class="tre-dt-ff"></select>
					<input class="tre-dt-small tre-dt-fv" placeholder="${__("value, e.g. Faulty (empty = all rows)")}" style="width:190px">
				</div>
				<div class="tre-dt-rows"></div></div>`).appendTo($b);
			const $src = $w.find(".tre-dt-src"), $cols = $w.find(".tre-dt-cols"), $rows = $w.find(".tre-dt-rows");
			const $ff = $w.find(".tre-dt-ff"), $fv = $w.find(".tre-dt-fv").val(cfg.fv || "");
			let sources = [];
			const fields = () => ((sources.find((s) => s.source === r.source) || {}).fields) || [];
			const flabel = (fn) => (fields().find((f) => f.fieldname === fn) || {}).label || fn;

			const draw_filter = () => {
				$ff.empty().append(`<option value="">${__("(no filter)")}</option>`);
				fields().forEach((f) => $ff.append(`<option value="${esc(f.fieldname)}">${esc(f.label)}</option>`));
				$ff.val(cfg.ff || "");
			};

			const draw_cols = () => {
				$cols.empty();
				if (!cfg.cols.length) $cols.append(`<div class="tre-dt-note">${__("No columns yet – add a field, a custom column or a choice column.")}</div>`);
				cfg.cols.forEach((c, i) => {
					const kind = c.k || "field";
					const $c = $(`<div class="tre-dt-col">
						<input class="tre-dt-h" placeholder="${__("Column header")}">
						<select></select>
						<input class="tre-dt-small tre-dt-o" placeholder="${__("Choices, e.g. Pass, Fail, N/A")}" style="${kind === "choice" ? "" : "display:none"}">
						<button data-a="up" title="${__("Move left")}">↑</button><button data-a="down" title="${__("Move right")}">↓</button><button data-a="del" title="${__("Remove column")}">✕</button>
					</div>`).appendTo($cols);
					$c.find(".tre-dt-h").val(c.h || "").on("input", (e) => { c.h = e.target.value; this.dt_save(r, cfg); draw_rows(); });
					const $sel = $c.find("select");
					fields().forEach((f) => $sel.append(`<option value="f:${esc(f.fieldname)}">${esc(__("Field"))}: ${esc(f.label)}</option>`));
					if (kind === "field" && c.f && !fields().some((f) => f.fieldname === c.f)) $sel.append(`<option value="f:${esc(c.f)}">${esc(__("Field"))}: ${esc(c.f)}</option>`);
					$sel.append(`<option value="k:text">${__("Custom text (typed per row)")}</option>`);
					$sel.append(`<option value="k:choice">${__("Choices (tick boxes)")}</option>`);
					$sel.val(kind === "field" ? `f:${c.f || ""}` : `k:${kind}`);
					$sel.on("change", () => {
						const v = $sel.val();
						const old_label = kind === "field" ? flabel(c.f) : "";
						if (v.startsWith("f:")) {
							c.k = undefined; c.f = v.slice(2);
							if (!c.h || c.h === old_label) c.h = flabel(c.f);
						} else {
							c.k = v.slice(2); delete c.f;
							if (c.k === "choice" && !c.o) c.o = "Pass, Fail, N/A";
							if (c.k === "choice" && (!c.h || c.h === old_label)) c.h = c.o.split(",").map((x) => x.trim()).join(" / ");
						}
						this.dt_save(r, cfg); draw_cols(); draw_rows();
					});
					$c.find(".tre-dt-o").val(c.o || "").on("input", (e) => { c.o = e.target.value; this.dt_save(r, cfg); draw_rows(); });
					$c.find("button").on("click", (e) => {
						e.preventDefault();
						const a = e.currentTarget.dataset.a;
						if (a === "del") cfg.cols.splice(i, 1);
						if (a === "up" && i > 0) cfg.cols.splice(i - 1, 0, cfg.cols.splice(i, 1)[0]);
						if (a === "down" && i < cfg.cols.length - 1) cfg.cols.splice(i + 1, 0, cfg.cols.splice(i, 1)[0]);
						this.dt_save(r, cfg); draw_cols(); draw_rows();
					});
				});
			};

			let data = null; // fetched rows
			const draw_rows = () => {
				$rows.empty();
				if (!r.source) return $rows.append(`<div class="tre-dt-note">${__("Choose where the rows come from.")}</div>`);
				if (!data) return $rows.append(`<div class="tre-dt-note">${__("Loading rows…")}</div>`);
				cfg.extra = Array.isArray(cfg.extra) ? cfg.extra : [];
				cfg.hide = Array.isArray(cfg.hide) ? cfg.hide : [];
				const $t = $(`<table class="tre-dt-grid"><thead><tr></tr></thead><tbody></tbody></table>`).appendTo($rows);
				const $hr = $t.find("thead tr");
				if (r.sl_no) $hr.append(`<th style="width:36px">${__("Sl. No")}</th>`);
				cfg.cols.forEach((c) => $hr.append(`<th>${esc(c.h || "")}</th>`));
				$hr.append(`<th style="width:28px"></th>`);
				const $tb = $t.find("tbody");
				let n = 0;
				// one cell; store(colid, value) saves it
				const cell = ($td, c, cur, store, typed) => {
					if (c.k === "choice") {
						const $s = $(`<div class="tre-seg"></div>`).appendTo($td);
						(c.o || "").split(",").map((x) => x.trim()).filter(Boolean).forEach((o) => {
							$(`<button class="${cur === o ? "on" : ""}">${esc(o)}</button>`).appendTo($s).on("click", (e) => {
								e.preventDefault();
								const on = !$(e.currentTarget).hasClass("on");
								store(c.id, on ? o : "");
								$s.find("button").removeClass("on");
								if (on) $(e.currentTarget).addClass("on");
							});
						});
					} else if (typed) {
						$(`<input placeholder="…">`).val(cur || "").appendTo($td).on("input", (e) => store(c.id, e.target.value));
					} else {
						$td.text(cur || "");
					}
				};
				// rows read from the source
				data.forEach((row) => {
					const hidden = cfg.hide.includes(row.name);
					const $tr = $(`<tr${hidden ? ' style="opacity:.4;text-decoration:line-through"' : ""}></tr>`).appendTo($tb);
					if (r.sl_no) $tr.append(`<td style="text-align:center">${hidden ? "" : ++n}</td>`);
					const mine = cfg.vals[row.name] || {};
					const store = (id, v) => { cfg.vals[row.name] = Object.assign(cfg.vals[row.name] || {}, { [id]: v }); this.dt_save(r, cfg); };
					cfg.cols.forEach((c) => {
						const $td = $(`<td></td>`).appendTo($tr);
						if (c.k === "text" || c.k === "choice") cell($td, c, mine[c.id], store, true);
						else cell($td, c, (row.cells || {})[c.f], store, false);
					});
					$(`<td style="text-align:center"><button class="btn btn-xs btn-link" title="${hidden ? __("Print this row again") : __("Don't print this row")}">${hidden ? "↺" : "✕"}</button></td>`)
						.appendTo($tr).find("button").on("click", (e) => {
							e.preventDefault();
							cfg.hide = hidden ? cfg.hide.filter((x) => x !== row.name) : cfg.hide.concat([row.name]);
							this.dt_save(r, cfg); draw_rows();
						});
				});
				// rows added by hand – every column is typed
				cfg.extra.forEach((ex, i) => {
					const $tr = $(`<tr style="background:rgba(36,144,239,.05)"></tr>`).appendTo($tb);
					if (r.sl_no) $tr.append(`<td style="text-align:center">${++n}</td>`);
					const store = (id, v) => { ex[id] = v; this.dt_save(r, cfg); };
					cfg.cols.forEach((c) => cell($(`<td></td>`).appendTo($tr), c, ex[c.id], store, true));
					$(`<td style="text-align:center"><button class="btn btn-xs btn-link" title="${__("Remove this row")}">✕</button></td>`)
						.appendTo($tr).find("button").on("click", (e) => {
							e.preventDefault();
							cfg.extra.splice(i, 1);
							this.dt_save(r, cfg); draw_rows();
						});
				});
				if (!data.length && !cfg.extra.length) {
					const tpl = this.frm.doctype === "Technical Report Template";
					$tb.append(`<tr><td colspan="${cfg.cols.length + 2}" class="tre-dt-note">${tpl ? __("The rows are filled from each report's linked document.")
						: __("No rows found – link the document on the report (e.g. the Evaluation Report) or change the filter.")}</td></tr>`);
				}
				const $add = $(`<button class="btn btn-xs btn-default" style="margin-top:4px">+ ${__("Add row")}</button>`).appendTo($rows);
				$add.on("click", (e) => {
					e.preventDefault();
					cfg.extra.push({ id: uid() });
					this.dt_save(r, cfg); draw_rows();
					$rows.find("tbody tr:last input").first().trigger("focus");
				});
				const shown = data.length - data.filter((x) => cfg.hide.includes(x.name)).length;
				$rows.append(`<div class="tre-dt-note">${__("{0} rows from the source (read again every time the report is printed) + {1} added by hand. ✕ hides a source row from the PDF.", [shown, cfg.extra.length])}</div>`);
			};

			const fetch_rows = () => {
				data = null; draw_rows();
				if (!r.source) return;
				frappe.call({
					method: "tsl_reports.data_table.get_rows",
					args: { doc: this.frm.doc, source: r.source, col_config: JSON.stringify({ ff: cfg.ff || "", fv: cfg.fv || "" }) },
				}).then((m) => { data = ((m && m.message) || {}).rows || []; draw_rows(); })
					.catch(() => { data = []; draw_rows(); });
			};

			const set_source = (v, first) => {
				this.set(r, "source", v);
				if (!cfg.cols.length) {
					const fl = fields();
					const pick = fl.filter((f) => f.in_list_view).length ? fl.filter((f) => f.in_list_view) : fl;
					cfg.cols = pick.slice(0, 3).map((f) => ({ id: uid(), h: f.label, f: f.fieldname }));
					this.dt_save(r, cfg);
				}
				if (!first) { cfg.ff = ""; cfg.fv = ""; $fv.val(""); this.dt_save(r, cfg); }
				draw_filter(); draw_cols(); fetch_rows();
			};

			this.dt_sources().then((list) => {
				sources = list;
				$src.empty().append(`<option value="">${__("Choose a table…")}</option>`);
				list.forEach((s) => $src.append(`<option value="${esc(s.source)}">${esc(s.label)}</option>`));
				if (r.source && !list.some((s) => s.source === r.source)) $src.append(`<option value="${esc(r.source)}">${esc(r.source)}</option>`);
				if (!r.source && !cfg.cols.length && list.length && list[0].linked) {
					$src.val(list[0].source);
					set_source(list[0].source, true); // e.g. Evaluation Report › Items, picked for you
					return;
				}
				$src.val(r.source || "");
				draw_filter(); draw_cols(); fetch_rows();
			});
			draw_cols(); draw_rows();

			$src.on("change", () => set_source($src.val(), false));
			$w.find(".tre-dt-reload").on("click", (e) => { e.preventDefault(); fetch_rows(); });
			$w.find(".tre-dt-add button").on("click", (e) => {
				e.preventDefault();
				const k = e.currentTarget.dataset.k;
				if (k === "field") {
					const f = fields().find((x) => !cfg.cols.some((c) => c.f === x.fieldname)) || fields()[0];
					cfg.cols.push({ id: uid(), h: f ? f.label : "", f: f ? f.fieldname : "" });
				} else if (k === "text") cfg.cols.push({ id: uid(), h: __("Remarks"), k: "text" });
				else cfg.cols.push({ id: uid(), h: "Pass / Fail / N/A", k: "choice", o: "Pass, Fail, N/A" });
				this.dt_save(r, cfg); draw_cols(); draw_rows();
			});
			$w.find(".tre-dt-sl").on("change", (e) => { this.set(r, "sl_no", e.target.checked ? 1 : 0); draw_rows(); });
			$ff.on("change", () => { cfg.ff = $ff.val(); this.dt_save(r, cfg); if (cfg.fv) fetch_rows(); });
			$fv.on("change", () => { cfg.fv = $fv.val(); this.dt_save(r, cfg); fetch_rows(); });
		}

		// --------------------------------------------------------- data ops
		set(r, field, value) {
			if ((r[field] || "") === (value || "")) return;
			r[field] = value;
			this.frm.dirty();
			this.after_change(false);
		}

		set_group(r, field, value) {
			// apply to the whole run of consecutive same-type blocks
			const rows = this.rows();
			let i = rows.indexOf(r);
			while (i > 0 && rows[i - 1].block_type === r.block_type) i--;
			for (; i < rows.length && rows[i].block_type === r.block_type; i++) rows[i][field] = value;
			this.frm.dirty();
			this.after_change(false);
		}

		fill_status(type, status) {
			let n = 0;
			this.rows().forEach((r) => { if (r.block_type === type && !r.status) { r.status = status; n++; } });
			this.frm.dirty();
			this.after_change(true);
			frappe.show_alert({ message: __("{0} rows marked {1}", [n, __(status)]), indicator: "green" });
		}

		insert_index() {
			const rows = this.rows();
			const sel = this.selected && this.row(this.selected);
			return sel ? rows.indexOf(sel) + 1 : rows.length;
		}

		add(type, index, values = {}) {
			const row = frappe.model.add_child(this.frm.doc, CDT, this.field);
			const rows = this.rows();
			const prev = rows[index - 1];
			Object.assign(row, { block_type: type }, values);
			if (type === "Image" && prev && prev.block_type === "Image" && !values.columns) {
				row.columns = prev.columns;
				row.image_height = prev.image_height;
			}
			rows.splice(rows.indexOf(row), 1);
			rows.splice(Math.min(index, rows.length), 0, row);
			this.renumber();
			this.frm.dirty();
			this.after_change(true);
			return row;
		}

		duplicate(r) {
			const vals = {};
			tsl_reports.BLOCK_FIELDS.forEach((f) => { if (f !== "block_type" && r[f] != null) vals[f] = r[f]; });
			const nr = this.add(r.block_type, this.rows().indexOf(r) + 1, vals);
			this.select(nr.name, true);
		}

		render_bulk_bar($l) {
			const n = this.checked.size, total = this.rows().length;
			const $bar = $(`<div class="tre-bulk">
				<b>${__("{0} selected", [n])}</b>
				<a href="#" class="all">${n === total ? __("Clear selection") : __("Select all {0}", [total])}</a>
				<span class="sp"></span>
				<button class="btn btn-xs btn-danger del">✕ ${__("Delete {0}", [n])}</button>
				<button class="btn btn-xs btn-default cancel">${__("Cancel")}</button></div>`).appendTo($l);
			$bar.find(".all").on("click", (e) => {
				e.preventDefault();
				if (n === total) this.checked.clear(); else this.rows().forEach((x) => this.checked.add(x.name));
				this.render_list();
			});
			$bar.find(".cancel").on("click", (e) => { e.preventDefault(); this.checked.clear(); this.render_list(); });
			$bar.find(".del").on("click", (e) => {
				e.preventDefault();
				frappe.confirm(__("Delete {0} selected block(s)?", [n]), () => this.remove_many([...this.checked]));
			});
		}

		remove_many(names) {
			const set = new Set(names);
			this.rows().filter((x) => set.has(x.name)).forEach((x) => frappe.model.clear_doc(x.doctype, x.name));
			this.frm.doc[this.field] = this.rows().filter((x) => !set.has(x.name));
			this.renumber();
			this.checked.clear();
			if (set.has(this.selected)) this.selected = null;
			this.frm.dirty();
			this.after_change(true);
			frappe.show_alert({ message: __("{0} block(s) deleted", [set.size]), indicator: "green" });
		}

		remove(r) {
			const doit = () => {
				const idx = this.rows().indexOf(r);
				frappe.model.clear_doc(r.doctype, r.name);
				this.frm.doc[this.field] = this.rows().filter((x) => x.name !== r.name);
				this.renumber();
				const next = this.rows()[idx] || this.rows()[idx - 1];
				this.selected = next ? next.name : null;
				this.frm.dirty();
				this.after_change(true);
			};
			const has_content = r.title || r.content || r.image || r.value;
			if (has_content && r.block_type !== "Page Break") {
				frappe.confirm(__("Delete this {0} block?", [(TYPES[r.block_type] || {}).label || r.block_type]), doit);
			} else {
				doit();
			}
		}

		move(from, to) {
			const rows = this.rows();
			if (to < 0 || to >= rows.length || from === to) return;
			const [r] = rows.splice(from, 1);
			rows.splice(to, 0, r);
			this.renumber();
			this.frm.dirty();
			this.after_change(true);
		}

		renumber() { this.rows().forEach((r, i) => { r.idx = i + 1; }); }

		select(name, focus) {
			this.selected = name;
			this.render_list();
			if (focus) {
				const $c = this.$list.find(`.tre-card[data-name="${CSS.escape(name)}"]`);
				const $i = $c.find("input.tre-in").first();
				if ($i.length) $i.trigger("focus");
				if ($c.length && $c[0].scrollIntoView) $c[0].scrollIntoView({ block: "nearest" });
			}
		}

		after_change(structural) {
			if (structural) {
				this.render_toolbar_only();
				this.render_list();
			}
			// keep the advanced grid in sync (it lives in a collapsed section)
			clearTimeout(this._grid_t);
			this._grid_t = setTimeout(() => {
				this._silent = true;
				this.frm.refresh_field(this.field);
				this._silent = false;
			}, 600);
			if (this.show_preview) this.refresh_preview();
		}

		render_toolbar_only() {
			const $old = this.$root.find(".tre-toolbar");
			const $tmp = $("<div>");
			const root = this.$root;
			this.$root = $tmp;
			this.render_toolbar();
			this.$root = root;
			$old.replaceWith($tmp.children());
		}

		// --------------------------------------------------------- drag & drop
		bind_drag($c, r) {
			const $h = $c.find(".tre-handle");
			$h.on("dragstart", (e) => {
				this._drag = r.name;
				const dt = e.originalEvent.dataTransfer;
				dt.effectAllowed = "move";
				dt.setData("text/plain", r.name);
				if (dt.setDragImage) dt.setDragImage($c[0], 20, 20);
			});
			$h.on("dragend", () => { this._drag = null; this.$list.find(".drop-before,.drop-after").removeClass("drop-before drop-after"); });
			$c.on("dragover", (e) => {
				if (!this._drag) return;
				e.preventDefault();
				const rect = $c[0].getBoundingClientRect();
				const after = e.originalEvent.clientY > rect.top + rect.height / 2;
				this.$list.find(".drop-before,.drop-after").removeClass("drop-before drop-after");
				$c.addClass(after ? "drop-after" : "drop-before");
			});
			$c.on("drop", (e) => {
				if (!this._drag) return;
				e.preventDefault();
				e.stopPropagation();
				const rows = this.rows();
				const from = rows.findIndex((x) => x.name === this._drag);
				let to = rows.indexOf(r) + ($c.hasClass("drop-after") ? 1 : 0);
				if (from < to) to--;
				this._drag = null;
				this.move(from, to);
			});
		}

		bind_file_drop() {
			const el = this.$root[0];
			const has_files = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files");
			el.addEventListener("dragover", (e) => { if (has_files(e)) { e.preventDefault(); this.$root.addClass("files-over"); } });
			el.addEventListener("dragleave", (e) => { if (!el.contains(e.relatedTarget)) this.$root.removeClass("files-over"); });
			el.addEventListener("drop", (e) => {
				if (!has_files(e)) return;
				e.preventDefault();
				this.$root.removeClass("files-over");
				const card = e.target.closest && e.target.closest(".tre-card");
				let idx = this.rows().length;
				if (card) {
					const r = this.row(card.dataset.name);
					// dropping onto an empty photo block fills it
					if (r && r.block_type === "Image" && !r.image && e.dataTransfer.files.length === 1) {
						return this.upload_files(e.dataTransfer.files, null, r);
					}
					idx = this.rows().indexOf(r) + 1;
				}
				this.upload_files(e.dataTransfer.files, idx);
			});
		}

		// --------------------------------------------------------- photos
		pick_photos(index, replace_row) {
			// phones / tablets: choose Camera or Gallery; computers: file picker as before
			tsl_reports.choose_images({
				frm: this.frm,
				multiple: !replace_row,
				on_files: async (files, from_camera) => {
					const next = await this.upload_files(files, index, replace_row);
					if (from_camera && !replace_row && next != null) {
						tsl_reports.ask_another(() => this.pick_camera_again(next));
					}
				},
			});
		}

		pick_camera_again(index) {
			tsl_reports.take_photo(this.frm, async (files) => {
				const next = await this.upload_files(files, index);
				if (next != null) tsl_reports.ask_another(() => this.pick_camera_again(next));
			});
		}

		async upload_files(files, index, replace_row) {
			// File objects are uploaded here; strings are URLs already uploaded (phone: reviewed / cropped first)
			files = Array.from(files || []).filter((f) => typeof f === "string" || /^image\//.test(f.type));
			if (!files.length) return frappe.show_alert({ message: __("Please choose image files"), indicator: "orange" });

			// fill empty photo placeholders (from templates) first, in order
			const start = index == null ? this.rows().length : index;
			const placeholders = replace_row ? [replace_row] : this.empty_image_run(start);
			let at = start;
			let done = 0;
			frappe.show_progress(__("Uploading photos"), 0, files.length, __("Please wait…"));
			try {
				for (const f of files) {
					const url = typeof f === "string" ? f : await this.upload(f);
					const target = placeholders.shift();
					if (target) {
						target.image = url;
						this.frm.dirty();
						at = this.rows().indexOf(target) + 1;
					} else {
						this.add("Image", at, { image: url, title: "" });
						at++;
					}
					done++;
					frappe.show_progress(__("Uploading photos"), done, files.length, `${done} / ${files.length}`);
				}
			} catch (e) {
				console.error(e);
				frappe.msgprint(__("Upload failed: {0}", [e.message || e]));
			} finally {
				frappe.hide_progress();
				this.after_change(true);
				if (done) frappe.show_alert({ message: __("{0} photo(s) added – add a caption to each", [done]), indicator: "green" });
			}
			return done ? at : null; // where the next photo goes
		}

		empty_image_run(index) {
			// empty photo placeholders (e.g. from a template) after index, else anywhere in the report
			const empty = (r) => r.block_type === "Image" && !r.image;
			const rows = this.rows();
			const after = rows.slice(index).filter(empty);
			return after.length ? after : rows.filter(empty);
		}

		async upload(file) {
			const fd = new FormData();
			fd.append("file", file, file.name);
			fd.append("is_private", UPLOAD_PRIVATE);
			fd.append("folder", "Home/Attachments");
			fd.append("optimize", 1);
			if (!this.frm.is_new()) {
				fd.append("doctype", this.frm.doctype);
				fd.append("docname", this.frm.docname);
			}
			const res = await fetch("/api/method/upload_file", {
				method: "POST",
				headers: { "X-Frappe-CSRF-Token": frappe.csrf_token, Accept: "application/json" },
				body: fd,
			});
			const j = await res.json().catch(() => ({}));
			if (!res.ok || !j.message) {
				let msg = res.statusText;
				try { msg = JSON.parse(JSON.parse(j._server_messages)[0]).message; } catch (e) { /* ignore */ }
				throw new Error(msg || "Upload failed");
			}
			return j.message.file_url;
		}

		rotate(r, degrees) {
			frappe.call({
				method: "tsl_reports.api.rotate_image",
				args: { file_url: r.image, degrees, doctype: this.frm.doctype, docname: this.frm.docname },
				freeze: true, freeze_message: __("Rotating…"),
				callback: (res) => {
					if (!res.message) return;
					this.set(r, "image", res.message);
					this.render_list();
				},
			});
		}

		// --------------------------------------------------------- preview
		toggle_preview() {
			this.show_preview = !this.show_preview;
			try { localStorage.setItem("tre-preview", this.show_preview ? "1" : "0"); } catch (e) { /* ignore */ }
			this.render();
		}

		refresh_preview(now) {
			clearTimeout(this._pv_t);
			const run = () => {
				const seq = (this._pv_seq = (this._pv_seq || 0) + 1); // ignore late, out-of-order replies
				const $st = this.$layout.find(".tre-pv-status").text(__("Updating preview…"));
				frappe.call({
					method: "tsl_reports.api.preview_html",
					args: { doc: this.frm.doc },
					callback: (r) => {
						if (seq !== this._pv_seq) return;
						const frame = this.$layout.find(".tre-pv-frame")[0];
						if (!frame || r.message == null) return;
						// keep scroll position between refreshes
						let y = 0;
						try { y = frame.contentWindow.scrollY; } catch (e) { /* ignore */ }
						frame.onload = () => { try { frame.contentWindow.scrollTo(0, y); } catch (e) { /* ignore */ } };
						frame.srcdoc = r.message;
						$st.html(`${__("Preview – page breaks and page numbers are shown in PDF Preview")} · <a href="#" class="tre-pv-reload">${__("Refresh")}</a>`);
						$st.find(".tre-pv-reload").on("click", (e) => { e.preventDefault(); this.refresh_preview(true); });
					},
					error: (r) => {
						if (seq !== this._pv_seq) return;
						$st.html(`<span class="text-danger">${__("Preview failed – use PDF Preview, and send the error shown to your administrator.")}</span>`);
					},
				});
			};
			if (now) run();
			else this._pv_t = setTimeout(run, 1200);
		}

		pdf_preview() {
			frappe.call({
				method: "tsl_reports.api.preview_pdf",
				args: { doc: this.frm.doc },
				freeze: true,
				freeze_message: __("Generating PDF…"),
				callback: (r) => {
					if (!r.message) return;
					const bytes = Uint8Array.from(atob(r.message), (c) => c.charCodeAt(0));
					const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
					const d = new frappe.ui.Dialog({ title: __("PDF Preview"), size: "extra-large" });
					$(d.body).html(`<iframe src="${url}" style="width:100%;height:78vh;border:0"></iframe>`);
					d.set_primary_action(__("Download"), () => {
						const a = document.createElement("a");
						a.href = url;
						a.download = `${this.frm.doc.name || "report"}.pdf`;
						a.click();
					});
					d.onhide = () => setTimeout(() => URL.revokeObjectURL(url), 1000);
					d.show();
				},
			});
		}
	}

	// ------------------------------------------------------------------ public API
	tsl_reports.BLOCK_FIELDS = ["block_type", "title", "content", "value", "expected", "status",
		"image", "columns", "image_height", "col_labels", "no_number", "col4", "image_from", "choices", "allow_break", "status_labels", "source", "col_config", "sl_no"];
	tsl_reports.BlockEditor = BlockEditor;
	tsl_reports.label_defaults = { test: ["Pass", "Fail", "N/A"], check: ["Done", "N/A"] };

	// ------------------------------------------------------------------ photo source: camera or gallery
	tsl_reports.is_mobile = function () {
		const ua = navigator.userAgent || "";
		return /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
	};

	// camera = open the camera directly (rear camera); otherwise the gallery / file picker
	tsl_reports.open_picker = function (camera, multiple, on_files) {
		const $f = $(`<input type="file" accept="image/*" ${camera ? 'capture="environment"' : ""} ${multiple && !camera ? "multiple" : ""} style="display:none">`)
			.appendTo(document.body);
		$f.on("change", () => {
			const files = $f[0].files;
			$f.remove();
			if (files && files.length) on_files(files, camera);
		});
		$f.trigger("click");
	};

	// Phones: show the picked / taken photos in Frappe's own upload dialog first – there each photo can be
	// cropped (crop icon), removed or kept – then they are uploaded and their URLs handed on.
	tsl_reports.review_upload = function (frm, files, on_urls) {
		if (!frappe.ui.FileUploader) return on_urls(files);
		const urls = [];
		let up;
		try {
			up = new frappe.ui.FileUploader({
				files: Array.from(files),
				doctype: frm && !frm.is_new() ? frm.doctype : null,
				docname: frm && !frm.is_new() ? frm.docname : null,
				folder: "Home/Attachments",
				allow_multiple: true,
				make_attachments_public: true,
				disable_file_browser: true,
				dialog_title: __("Crop or upload photo"),
				restrictions: { allowed_file_types: ["image/*"] },
				on_success: (file_doc) => { if (file_doc && file_doc.file_url) urls.push(file_doc.file_url); },
			});
		} catch (e) {
			console.error(e);
			return on_urls(files);
		}
		// older uploaders ignore "files": add them
		try {
			const u = up.uploader;
			const have = u && (u.files && (u.files.value || u.files));
			if (u && u.add_files && have && !have.length) u.add_files(Array.from(files));
		} catch (e) { /* ignore */ }
		if (up.dialog) {
			up.dialog.$wrapper.on("hidden.bs.modal", () => { if (urls.length) on_urls(urls.slice()); });
		}
	};

	tsl_reports.take_photo = function (frm, on_files) {
		tsl_reports.open_picker(true, false, (files) => tsl_reports.review_upload(frm, files, (urls) => on_files(urls, true)));
	};

	tsl_reports.choose_images = function ({ frm, multiple, on_files }) {
		if (!tsl_reports.is_mobile()) return tsl_reports.open_picker(false, multiple, on_files);
		const d = new frappe.ui.Dialog({ title: __("Add Photo") });
		const $b = $(`<div class="tr-src">
			<button class="btn btn-primary btn-lg btn-block" data-c="1">📷&nbsp; ${__("Take Photo")}</button>
			<button class="btn btn-default btn-lg btn-block" data-c="0">🖼&nbsp; ${multiple ? __("Choose from Gallery (several)") : __("Choose from Gallery")}</button>
		</div>`).appendTo(d.body);
		$b.find("button").css({ padding: "14px", "font-size": "16px", "margin-bottom": "10px" });
		$b.find("button").on("click", (e) => {
			const camera = e.currentTarget.dataset.c === "1";
			// open the picker inside the tap itself (phones only allow it from a user action), then close the dialog
			tsl_reports.open_picker(camera, multiple, (files) => tsl_reports.review_upload(frm, files, (urls) => on_files(urls, camera)));
			d.hide();
		});
		d.show();
	};

	tsl_reports.ask_another = function (again) {
		const d = new frappe.ui.Dialog({
			title: __("Photo added"),
			primary_action_label: "📷 " + __("Take Another"),
			primary_action: () => { again(); d.hide(); },
			secondary_action_label: __("Done"),
			secondary_action: () => d.hide(),
		});
		d.show();
	};
	tsl_reports.load_label_defaults = function () {
		if (!frappe.db || !frappe.db.get_value) return Promise.resolve();
		tsl_reports._labels_loaded = true;  // re-read on every form load, so Settings changes show up at once
		return frappe.db.get_value("TSL Report Settings", "TSL Report Settings", ["test_labels", "check_labels"]).then((r) => {
			const m = (r && r.message) || {};
			const sp = (v) => (v || "").split(",").map((x) => x.trim()).filter(Boolean);
			if (sp(m.test_labels).length) tsl_reports.label_defaults.test = sp(m.test_labels);
			if (sp(m.check_labels).length) tsl_reports.label_defaults.check = sp(m.check_labels);
		}).catch(() => {});
	};

	tsl_reports.mount_editor = function (frm, opts) {
		if (!frm.fields_dict[opts.html_field]) return null;
		if (!frm.__tre || frm.__tre.frm !== frm) frm.__tre = new BlockEditor(frm, opts);
		frm.__tre.render();
		if (!frm.__tre_labels) {
			frm.__tre_labels = true;
			const before = JSON.stringify(tsl_reports.label_defaults);
			tsl_reports.load_label_defaults().then(() => {
				if (frm.__tre && JSON.stringify(tsl_reports.label_defaults) !== before) frm.__tre.render();
			});
		}
		return frm.__tre;
	};

	tsl_reports.rerender = function (frm) {
		const ed = frm.__tre;
		if (!ed || ed._silent) return;
		clearTimeout(ed._rr);
		ed._rr = setTimeout(() => ed.render(), 250);
	};

	// edits made in the advanced grid -> refresh the visual editor
	const rr = (frm) => tsl_reports.rerender(frm);
	const handlers = { tr_blocks_remove: rr, tr_blocks_move: rr, blocks_remove: rr, blocks_move: rr };
	tsl_reports.BLOCK_FIELDS.forEach((f) => { handlers[f] = rr; });
	frappe.ui.form.on(CDT, handlers);

	// header references / extra header rows changed -> refresh live preview
	const pv = (frm) => { if (frm.__tre && frm.__tre.show_preview) frm.__tre.refresh_preview(); };
	frappe.ui.form.on("Technical Report Header Field", { label: pv, value: pv, full_width: pv,
		tr_header_refs_remove: pv, tr_extra_fields_remove: pv });
})();
