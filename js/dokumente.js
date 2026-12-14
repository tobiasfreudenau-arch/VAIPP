// Modul Dokumente (ab 1.9.0): Arbeitsanweisungen & Monatsbestätigungen lesen und per Finger unterschreiben
(function () {
  const A = window.APP; if (!A || !window.MOD) return;
  const { state, render, topbar, go, toast, overlay, hideOverlay, sheet, confirmDlg, esc, fmtD, fmtDT } = A;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const de = I18N.lang !== 'en';
  const T = (d, e) => de ? d : (e || d);
  const errMsg = e => (e && e.message) || 'Fehler';
  const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const monatText = p => { const m = String(p || '').match(/^(\d{4})-(\d{2})$/); return m ? MON[Number(m[2]) - 1] + ' ' + m[1] : ''; };
  const STATUS = { offen: T('offen', 'open'), unterschrieben: T('unterschrieben', 'signed') };

  // Karte für die Startseite (wird in modules.js → drawHome eingebaut)
  function homeKarte(b) {
    const l = (b && b.offeneDokumente) || [];
    if (!l.length) return '';
    return '<div class="card danger"><h3>✍️ ' + (l.length === 1 ? T('Dokument unterschreiben', 'Document to sign') : l.length + ' ' + T('Dokumente unterschreiben', 'documents to sign')) + '</h3>' +
      l.map(d => '<button class="list-item" data-nav="dok/' + esc(d.id) + '"><div class="main"><b>' + esc(d.titel) + '</b><span>' + esc(d.periodeText || T('Bitte lesen und unterschreiben', 'Please read and sign')) + '</span></div><div class="chev">›</div></button>').join('') + '</div>';
  }

  // Meine Dokumente
  async function viewListe() {
    render(topbar(T('Meine Dokumente', 'My documents'), { back: 'home' }) + '<main><div class="spinner"></div></main>');
    let l = []; try { l = await API.call('docMeine'); } catch (e) { toast(errMsg(e), true); }
    const offen = l.filter(d => d.status === 'offen'), fertig = l.filter(d => d.status === 'unterschrieben');
    let h = topbar(T('Meine Dokumente', 'My documents'), { back: 'home' }) + '<main>';
    if (!l.length) h += '<div class="card"><p class="muted" style="margin:0">' + T('Keine Dokumente vorhanden.', 'No documents.') + '</p></div>';
    if (offen.length) h += '<h3>' + T('Zu unterschreiben', 'To sign') + '</h3>' + offen.map(item).join('');
    if (fertig.length) h += '<h3 class="mt">' + T('Unterschrieben', 'Signed') + '</h3>' + fertig.map(item).join('');
    render(h + '</main>');
  }
  const item = d => '<button class="list-item" data-nav="dok/' + esc(d.id) + '"><div class="main"><b>' + esc(d.titel) + (d.periodeText ? ' · ' + esc(d.periodeText) : '') + '</b><span>' +
    (d.status === 'unterschrieben' ? '✓ ' + T('unterschrieben am', 'signed on') + ' ' + fmtDT(d.unterschriebenAm) : T('offen seit', 'open since') + ' ' + fmtD(d.erstelltAm)) + '</span></div><div class="chev">›</div></button>';

  // Ein Dokument lesen + unterschreiben
  async function viewDok(id) {
    render(topbar(T('Dokument', 'Document'), { back: 'home' }) + '<main><div class="spinner"></div></main>');
    let d; try { d = await API.call('docGet', { id }); } catch (e) { return render(topbar(T('Dokument', 'Document'), { back: 'home' }) + '<main><div class="card danger">' + esc(errMsg(e)) + '</div></main>'); }
    const kannSign = d.eigenes && d.status === 'offen';
    let h = topbar(d.titel, { back: A.isMgmt() && !d.eigenes ? 'dokadmin' : 'home' }) + '<main>';
    if (d.status === 'unterschrieben') h += '<div class="card ok"><b>✓ ' + T('Unterschrieben am', 'Signed on') + ' ' + fmtDT(d.unterschriebenAm) + '</b>' + (d.pdfUrl && A.isMgmt() ? '<div class="mt"><a class="btn small secondary" href="' + esc(d.pdfUrl) + '" target="_blank" rel="noopener">PDF öffnen</a></div>' : '<p class="small muted" style="margin:6px 0 0">' + T('Eine Kopie hast du per E-Mail bekommen.', 'You received a copy by e-mail.') + '</p>') + '</div>';
    h += '<div class="card dok-text">' + d.html + '</div>';
    if (d.status === 'unterschrieben' && d.bemerkung) h += '<div class="card"><b>' + T('Bemerkung', 'Remark') + ':</b> ' + esc(d.bemerkung) + '</div>';
    if (kannSign) {
      h += '<div class="card gold">' +
        (d.monatlich ? '<label class="lbl">' + T('Bemerkung (freiwillig, z. B. fehlendes Blatt)', 'Remark (optional)') + '</label><textarea id="d-bem" maxlength="500" placeholder="' + T('Nur ausfüllen, wenn etwas nicht stimmt', 'Only if something is not right') + '"></textarea>' : '') +
        '<button type="button" class="chip mt" id="d-gel" style="width:100%;text-align:left;padding:10px 12px">☐ ' + esc(d.bestaetigung) + '</button>' +
        '<h3 class="mt">' + T('Unterschrift', 'Signature') + '</h3><div class="sig-box" id="d-sig"></div>' +
        '<div class="row mt"><button class="btn small ghost" id="d-clr">' + T('Löschen', 'Clear') + '</button></div>' +
        '<button class="btn mt" id="d-ok">✍️ ' + T('Verbindlich unterschreiben', 'Sign') + '</button></div>';
    }
    render(h + '</main>');
    if (!kannSign) return;
    let gelesen = false;
    $('#d-gel').onclick = () => { gelesen = !gelesen; $('#d-gel').classList.toggle('on', gelesen); $('#d-gel').textContent = (gelesen ? '☑ ' : '☐ ') + d.bestaetigung; };
    const pad = SIG($('#d-sig'), { hint: T('Hier mit dem Finger unterschreiben', 'Sign here with your finger') });
    $('#d-clr').onclick = () => pad.clear();
    $('#d-ok').onclick = async () => {
      if (!gelesen) return toast(T('Bitte zuerst bestätigen, dass du das Dokument gelesen hast', 'Please confirm that you have read the document'), true);
      if (pad.isEmpty()) return toast(T('Bitte unterschreiben', 'Please sign'), true);
      overlay(T('Wird gespeichert …', 'Saving …'));
      try {
        await API.call('docSign', { id, gelesen: true, unterschrift: pad.dataUrl(), bemerkung: $('#d-bem') ? $('#d-bem').value.trim() : '', geraet: navigator.userAgent }, { timeout: 120000 });
        hideOverlay(); state.boot = null; toast(T('Unterschrieben ✓', 'Signed ✓')); go('home');
      } catch (e) { hideOverlay(); toast(errMsg(e), true); }
    };
  }

  // Verwaltung (Management): wer hat unterschrieben, Dokumente verschicken
  async function viewAdmin() {
    if (!A.isMgmt()) return go('home');
    render(topbar(T('Dokumente & Unterschriften', 'Documents'), { back: 'home' }) + '<main><div class="spinner"></div></main>');
    let r; try { r = await API.call('docAdmin'); } catch (e) { return render(topbar('Dokumente', { back: 'home' }) + '<main><div class="card danger">' + esc(errMsg(e)) + '</div></main>'); }
    const gruppen = {};
    r.dokumente.forEach(d => { const k = d.titel + (d.periodeText ? ' · ' + d.periodeText : ''); (gruppen[k] = gruppen[k] || []).push(d); });
    let h = topbar(T('Dokumente & Unterschriften', 'Documents'), { back: 'home' }) + '<main>';
    if (A.isAdmin()) h += '<button class="btn" id="a-neu">＋ ' + T('Dokument verschicken', 'Send document') + '</button><p class="small muted center" style="margin:6px 0 14px">' + T('Automatisch: am 1. jedes Monats „Bestätigung Tageskontrollblätter“ an alle, die im Vormonat Touren gefahren sind.', 'Automatic monthly confirmation on the 1st.') + '</p>';
    if (!r.dokumente.length) h += '<div class="card"><p class="muted" style="margin:0">' + T('Noch keine Dokumente verschickt.', 'No documents yet.') + '</p></div>';
    Object.keys(gruppen).forEach(k => {
      const l = gruppen[k]; const ok = l.filter(d => d.status === 'unterschrieben').length;
      h += '<div class="card"><h3>' + esc(k) + ' <span class="badge' + (ok < l.length ? ' red' : '') + '">' + ok + '/' + l.length + '</span></h3>' +
        l.sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name, 'de') : a.status === 'offen' ? -1 : 1)).map(d =>
          '<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><span class="grow">' + (d.status === 'unterschrieben' ? '✅ ' : '⏳ ') + esc(d.name) + '<br><span class="small muted">' + (d.status === 'unterschrieben' ? fmtDT(d.unterschriebenAm) + (d.bemerkung ? ' · ' + T('Bemerkung', 'Remark') + ': ' + esc(d.bemerkung) : '') : T('offen seit', 'open since') + ' ' + fmtD(d.erstelltAm)) + '</span></span>' +
          (d.pdfUrl ? '<a class="chip" style="min-height:36px;padding:6px 10px" href="' + esc(d.pdfUrl) + '" target="_blank" rel="noopener">PDF</a>' : (A.isAdmin() ? '<button class="chip" style="min-height:36px;padding:6px 10px" data-storno="' + esc(d.id) + '">' + T('Zurückziehen', 'Withdraw') + '</button>' : '')) + '</div>').join('') + '</div>';
    });
    render(h + '</main>');
    $$('[data-storno]').forEach(b => b.onclick = async () => { if (!(await confirmDlg(T('Dokument zurückziehen?', 'Withdraw document?')))) return; try { await API.call('docStorno', { id: b.getAttribute('data-storno') }); toast('✓'); viewAdmin(); } catch (e) { toast(errMsg(e), true); } });
    if ($('#a-neu')) $('#a-neu').onclick = () => neuSheet(r);
  }

  function neuSheet(r) {
    const f = { vorlage: r.vorlagen[0].key, periode: r.vormonat, ids: new Set(), alleFahrer: false };
    const vl = () => r.vorlagen.find(v => v.key === f.vorlage) || {};
    const monate = []; { const d = new Date(); d.setDate(1); for (let i = 0; i < 4; i++) { monate.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); d.setMonth(d.getMonth() - 1); } }
    const s = sheet('<h2>' + T('Dokument verschicken', 'Send document') + '</h2><div id="n-body"></div>');
    const draw = () => {
      const v = vl();
      $('#n-body', s.el).innerHTML =
        '<label class="lbl">' + T('Vorlage', 'Template') + '</label><div class="chips two">' + r.vorlagen.map(x => '<button class="chip ' + (x.key === f.vorlage ? 'on' : '') + '" data-v="' + x.key + '">' + esc(x.titel) + '</button>').join('') + '</div>' +
        (v.monatlich ? '<label class="lbl mt">' + T('Monat', 'Month') + '</label><div class="chips two">' + monate.map(m => '<button class="chip ' + (m === f.periode ? 'on' : '') + '" data-p="' + m + '">' + monatText(m) + '</button>').join('') + '</div>' +
          '<button class="chip mt ' + (f.alleFahrer ? 'on' : '') + '" id="n-alle" style="width:100%">' + T('Alle Fahrer mit Touren im gewählten Monat', 'All drivers with tours in that month') + '</button>' : '') +
        (f.alleFahrer ? '' : '<label class="lbl mt">' + T('Mitarbeiter', 'Employees') + ' (' + f.ids.size + ')</label><div style="max-height:38vh;overflow:auto">' + r.mitarbeiter.map(m => '<button class="chip ' + (f.ids.has(m.id) ? 'on' : '') + '" data-u="' + m.id + '" style="width:100%;text-align:left;margin-bottom:6px;padding:8px 12px">' + esc(m.name) + ' <span class="small muted">' + esc(m.bereich || '') + '</span></button>').join('') + '</div>') +
        '<button class="btn mt" id="n-ok">' + T('Verschicken', 'Send') + '</button>';
      $$('[data-v]', s.el).forEach(b => b.onclick = () => { f.vorlage = b.getAttribute('data-v'); if (!vl().monatlich) f.alleFahrer = false; draw(); });
      $$('[data-p]', s.el).forEach(b => b.onclick = () => { f.periode = b.getAttribute('data-p'); draw(); });
      $$('[data-u]', s.el).forEach(b => b.onclick = () => { const id = b.getAttribute('data-u'); f.ids.has(id) ? f.ids.delete(id) : f.ids.add(id); draw(); });
      if ($('#n-alle', s.el)) $('#n-alle', s.el).onclick = () => { f.alleFahrer = !f.alleFahrer; draw(); };
      $('#n-ok', s.el).onclick = async () => {
        overlay('…');
        try { const x = await API.call('docCreate', { vorlage: f.vorlage, periode: f.periode, userIds: Array.from(f.ids), alleFahrer: f.alleFahrer }); hideOverlay(); s.close(); toast(x.angelegt + ' ' + T('verschickt', 'sent')); viewAdmin(); }
        catch (e) { hideOverlay(); toast(errMsg(e), true); }
      };
    };
    draw();
  }

  window.DOK = { homeKarte };
  Object.assign(MOD.routes, { dokumente: viewListe, dok: viewDok, dokadmin: viewAdmin });
})();
