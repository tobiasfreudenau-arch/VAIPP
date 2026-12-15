// Modul Push-Nachrichten (ab 1.10.0): Handy bei Firebase Cloud Messaging anmelden, Nachrichten vom Management verschicken
(function () {
  const A = window.APP; if (!A || !window.MOD) return;
  const { state, render, topbar, go, toast, overlay, hideOverlay, sheet, esc, fmtDT } = A;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const de = I18N.lang !== 'en';
  const T = (d, e) => de ? d : (e || d);
  const errMsg = e => (e && e.message) || 'Fehler';
  const ls = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } };

  // Firebase-Projekt „viapp-firebase“ (diese Werte sind öffentlich und gehören in die App)
  const FB = {
    apiKey: 'AIzaSyD5tJyWzejR-2yASDd586p04rwBk5rGfx8',
    authDomain: 'viapp-firebase.firebaseapp.com',
    projectId: 'viapp-firebase',
    storageBucket: 'viapp-firebase.firebasestorage.app',
    messagingSenderId: '57524954501',
    appId: '1:57524954501:web:0ac07b7c244373eac810ec'
  };
  const VAPID = 'BNuDVOahCG46m5VF3C_9oASNzcIjFGMMdCPBqogPX9J9T27Mgu0BBitCvF8lr3Bh6MsqfU-2EVv3WEldTxQt2l8';
  const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installiert = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const moeglich = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const plattform = () => (ios ? 'iOS' : /Android/.test(navigator.userAgent) ? 'Android' : 'PC') + (installiert() ? ' (App)' : ' (Browser)');

  function ladeSkript(src) {
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('Firebase konnte nicht geladen werden')); document.head.appendChild(s); });
  }
  let fbBereit = null;
  function firebaseLaden() {
    if (!fbBereit) fbBereit = (async () => {
      if (!window.firebase) await ladeSkript(SDK + 'firebase-app-compat.js');
      if (!window.firebase.messaging) await ladeSkript(SDK + 'firebase-messaging-compat.js');
      if (!firebase.apps.length) firebase.initializeApp(FB);
      return firebase.messaging();
    })().catch(e => { fbBereit = null; throw e; });
    return fbBereit;
  }

  /**
   * Handy anmelden. fragen=true: Erlaubnis abfragen (nur nach Tipp auf einen Knopf).
   * Gibt 'ok' | 'denied' | 'unsupported' | 'ios-install' | Fehlertext zurück.
   */
  async function anmelden(fragen) {
    if (!state.user) return 'nouser';
    if (ios && !installiert()) return 'ios-install';
    if (!moeglich()) return 'unsupported';
    let p = Notification.permission;
    if (p === 'default' && fragen) { try { p = await Notification.requestPermission(); } catch (e) { p = 'denied'; } }
    if (p !== 'granted') return p === 'denied' ? 'denied' : 'default';
    const messaging = await firebaseLaden();
    const reg = await navigator.serviceWorker.ready;
    const token = await messaging.getToken({ vapidKey: VAPID, serviceWorkerRegistration: reg });
    if (!token) throw new Error(T('Kein Gerätekennzeichen erhalten', 'No device token'));
    const key = 'vip_push_' + state.user.id;
    let alt = {}; try { alt = JSON.parse(ls(key) || '{}') || {}; } catch (e) { }
    // nur neu melden, wenn sich das Kennzeichen geändert hat oder die letzte Meldung älter als 3 Tage ist
    if (alt.token !== token || Date.now() - (alt.am || 0) > 3 * 24 * 3600 * 1000) {
      await API.call('pushRegister', { fcmToken: token, geraet: navigator.userAgent, plattform: plattform() }, { timeout: 30000 });
      ls(key, JSON.stringify({ token, am: Date.now() }));
    }
    return 'ok';
  }
  let laeuft = false;
  async function auffrischen() { // leise beim Öffnen der App, ohne Nachfrage
    if (laeuft || !moeglich() || Notification.permission !== 'granted') return;
    laeuft = true; try { await anmelden(false); } catch (e) { console.warn('Push', e); } finally { laeuft = false; }
  }
  function meldung(r) {
    if (r === 'ok') return toast('🔔 ' + T('Benachrichtigungen sind an', 'Notifications are on'));
    if (r === 'ios-install') return hinweisIos();
    if (r === 'denied') return toast(T('Benachrichtigungen sind blockiert. Bitte in den Handy-Einstellungen für diese App erlauben.', 'Notifications are blocked. Please allow them in your phone settings.'), true);
    if (r === 'unsupported') return toast(T('Dieses Handy/dieser Browser kann keine Push-Nachrichten empfangen.', 'This device cannot receive push messages.'), true);
  }
  function hinweisIos() {
    sheet('<h2>📲 ' + T('App zum Home-Bildschirm hinzufügen', 'Add to home screen') + '</h2><p>' + T('Auf dem iPhone kommen Benachrichtigungen nur, wenn die App auf dem Home-Bildschirm liegt:', 'On iPhone notifications only work when the app is on the home screen:') + '</p>' +
      '<ol style="padding-left:20px;line-height:1.6"><li>' + T('Diese Seite in <b>Safari</b> öffnen', 'Open this page in <b>Safari</b>') + '</li><li>' + T('Unten auf <b>Teilen</b> tippen (Viereck mit Pfeil)', 'Tap <b>Share</b>') + '</li><li>' + T('<b>Zum Home-Bildschirm</b> wählen', 'Choose <b>Add to Home Screen</b>') + '</li><li>' + T('Die App über das neue Symbol öffnen, anmelden und „Benachrichtigungen einschalten“ tippen', 'Open the app from the new icon, log in and tap "Turn on notifications"') + '</li></ol>');
  }

  // Karte auf der Startseite: nur wenn Push noch nicht eingerichtet ist
  function homeKarte() {
    if (!state.user || !('Notification' in window || ios)) return '';
    const spaeter = Number(ls('vip_push_spaeter') || 0);
    if (spaeter && Date.now() - spaeter < 3 * 24 * 3600 * 1000) return '';
    if (ios && !installiert()) return '<div class="card gold" id="push-card"><h3>🔔 ' + T('Benachrichtigungen aufs Handy', 'Notifications') + '</h3><p class="small" style="margin:0 0 8px">' + T('Damit du Nachrichten der Firma direkt aufs iPhone bekommst, lege die App auf den Home-Bildschirm.', 'Add the app to your home screen to get notifications.') + '</p><div class="btn-row"><button class="btn small" id="push-wie">' + T('So geht’s', 'How') + '</button><button class="btn small ghost" id="push-spaeter">' + T('Später', 'Later') + '</button></div></div>';
    if (!moeglich() || Notification.permission !== 'default') return '';
    return '<div class="card gold" id="push-card"><h3>🔔 ' + T('Benachrichtigungen einschalten', 'Turn on notifications') + '</h3><p class="small" style="margin:0 0 8px">' + T('Dann meldet sich dein Handy, wenn du ein Protokoll oder Dokument unterschreiben musst, dein Urlaub entschieden wurde oder die Firma dir eine Nachricht schickt.', 'Your phone will tell you about protocols, documents, vacation and messages.') + '</p><div class="btn-row"><button class="btn small" id="push-ja">' + T('Einschalten', 'Turn on') + '</button><button class="btn small ghost" id="push-spaeter">' + T('Später', 'Later') + '</button></div></div>';
  }
  function homeBinden() {
    if ($('#push-ja')) $('#push-ja').onclick = async () => { overlay('…'); let r; try { r = await anmelden(true); } catch (e) { r = errMsg(e); } hideOverlay(); if (['ok', 'denied', 'unsupported', 'ios-install', 'default'].indexOf(r) < 0) toast(r, true); else meldung(r); const c = $('#push-card'); if (c && r !== 'default') c.remove(); };
    if ($('#push-wie')) $('#push-wie').onclick = hinweisIos;
    if ($('#push-spaeter')) $('#push-spaeter').onclick = () => { ls('vip_push_spaeter', String(Date.now())); const c = $('#push-card'); if (c) c.remove(); };
    auffrischen();
  }

  // Management: Nachricht an Mitarbeiter schicken
  async function viewAdmin() {
    if (!A.isMgmt()) return go('home');
    render(topbar(T('Nachricht an Mitarbeiter', 'Message to staff'), { back: 'home' }) + '<main><div class="spinner"></div></main>');
    let r; try { r = await API.call('pushEmpfaenger'); } catch (e) { return render(topbar(T('Nachricht', 'Message'), { back: 'home' }) + '<main><div class="card danger">' + esc(errMsg(e)) + '</div></main>'); }
    const f = { alle: true, ids: new Set() };
    const mitHandy = r.mitarbeiter.filter(m => m.geraete).length;
    const draw = () => {
      const anz = f.alle ? r.mitarbeiter.length : f.ids.size;
      let h = topbar(T('Nachricht an Mitarbeiter', 'Message to staff'), { back: 'home' }) + '<main>' +
        '<div class="card"><p class="small muted" style="margin:0">📱 ' + mitHandy + ' ' + T('von', 'of') + ' ' + r.mitarbeiter.length + ' ' + T('Mitarbeitern haben Benachrichtigungen eingeschaltet.', 'staff have notifications on.') + '</p></div>' +
        '<div class="card"><label class="lbl">' + T('Überschrift (freiwillig)', 'Title (optional)') + '</label><input type="text" id="p-titel" maxlength="80" placeholder="' + T('z. B. Wichtig: Glätte', 'e.g. Important') + '" value="' + esc(f.titel || '') + '">' +
        '<label class="lbl mt">' + T('Nachricht', 'Message') + '</label><textarea id="p-text" maxlength="500" rows="4" placeholder="' + T('Was sollen die Mitarbeiter wissen?', 'Your message') + '">' + esc(f.text || '') + '</textarea>' +
        '<label class="lbl mt">' + T('An', 'To') + '</label><div class="chips two"><button class="chip ' + (f.alle ? 'on' : '') + '" id="p-alle">' + T('Alle', 'All') + '</button><button class="chip ' + (!f.alle ? 'on' : '') + '" id="p-wahl">' + T('Auswählen', 'Select') + '</button></div>' +
        (f.alle ? '' : '<div class="mt" style="max-height:40vh;overflow:auto">' + r.mitarbeiter.map(m => '<button class="chip ' + (f.ids.has(m.id) ? 'on' : '') + '" data-u="' + esc(m.id) + '" style="width:100%;text-align:left;margin-bottom:6px;padding:8px 12px">' + (m.geraete ? '📱 ' : '<span style="opacity:.35">📵</span> ') + esc(m.name) + ' <span class="small muted">' + esc(m.bereich) + '</span></button>').join('') + '</div>') +
        '<button class="btn mt" id="p-senden">📣 ' + T('Senden', 'Send') + (anz ? ' (' + anz + ')' : '') + '</button>' +
        '<button class="btn small ghost mt" id="p-test" style="width:100%">' + T('Testnachricht an mich', 'Test message to me') + '</button></div>';
      if (r.verlauf && r.verlauf.length) h += '<h3 class="mt">' + T('Zuletzt gesendet', 'Recently sent') + '</h3>' + r.verlauf.map(v => '<div class="card"><span class="small muted">' + fmtDT(v.zeit) + '</span><br>' + esc(v.details) + '</div>').join('');
      render(h + '</main>');
      const merk = () => { f.titel = $('#p-titel').value; f.text = $('#p-text').value; };
      $('#p-alle').onclick = () => { merk(); f.alle = true; draw(); };
      $('#p-wahl').onclick = () => { merk(); f.alle = false; draw(); };
      $$('[data-u]').forEach(b => b.onclick = () => { merk(); const id = b.getAttribute('data-u'); f.ids.has(id) ? f.ids.delete(id) : f.ids.add(id); draw(); });
      $('#p-test').onclick = async () => { overlay('…'); try { await anmelden(true).catch(() => null); const x = await API.call('pushTest'); hideOverlay(); toast(x.gesendet ? '✓ ' + T('Test gesendet an', 'Sent to') + ' ' + x.gesendet + ' ' + T('Gerät(e)', 'device(s)') : T('Nicht zugestellt', 'Not delivered'), !x.gesendet); } catch (e) { hideOverlay(); toast(errMsg(e), true); } };
      $('#p-senden').onclick = async () => {
        merk();
        if (!String(f.text || '').trim()) return toast(T('Bitte eine Nachricht eingeben', 'Please enter a message'), true);
        if (!f.alle && !f.ids.size) return toast(T('Bitte Empfänger wählen', 'Please choose recipients'), true);
        if (!(await A.confirmDlg(T('Nachricht jetzt an ', 'Send now to ') + (f.alle ? T('alle Mitarbeiter', 'all staff') : f.ids.size + ' ' + T('Mitarbeiter', 'staff')) + T(' senden?', '?')))) return;
        overlay('…');
        try {
          const x = await API.call('pushSenden', { titel: f.titel, text: f.text, alle: f.alle, userIds: Array.from(f.ids) }, { timeout: 60000 });
          hideOverlay();
          toast('✓ ' + x.personen + ' ' + T('erreicht', 'reached') + (x.ohneHandy ? ' · ' + x.ohneHandy + ' ' + T('ohne Benachrichtigungen', 'without notifications') : ''));
          viewAdmin();
        } catch (e) { hideOverlay(); toast(errMsg(e), true); }
      };
    };
    draw();
  }

  window.PUSH = { anmelden, auffrischen, homeKarte, homeBinden, hinweisIos };
  Object.assign(MOD.routes, { pushadmin: viewAdmin });
})();
