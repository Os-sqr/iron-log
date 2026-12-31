"use strict";

/* OneDrive link: the app rebuilds the whole Excel file and uploads it to
   OneDrive/Apps/<app name>/IronLog.xlsx. One way only (phone -> Excel).
   Sign-in is Microsoft's OAuth code flow with PKCE, so there is no secret here.
   Needs the client id of an app registration (Settings). Uses S, save, render,
   toast and loadXLSX from app.js. */
const OD = (() => {
  const KEY = "ironlog.onedrive"; // tokens stay out of backups
  const AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0";
  const SCOPE = "Files.ReadWrite.AppFolder offline_access";
  const FILE_URL = "https://graph.microsoft.com/v1.0/me/drive/special/approot:/IronLog.xlsx:/content";
  const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch (e) {
      return {};
    }
  };
  let st = read();
  const put = (patch) => {
    st = { ...st, ...patch };
    localStorage.setItem(KEY, JSON.stringify(st));
  };
  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, "");
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));

  async function signIn() {
    if (!st.clientId) return toast("الصق معرّف التطبيق (Client ID) أولًا");
    const verifier = random();
    const state = random();
    put({ verifier, state });
    const challenge = b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    location.assign(
      `${AUTH}/authorize?` +
        new URLSearchParams({
          client_id: st.clientId,
          response_type: "code",
          redirect_uri: redirectUri(),
          scope: SCOPE,
          state,
          code_challenge: challenge,
          code_challenge_method: "S256",
        })
    );
  }

  async function token(params) {
    const res = await fetch(`${AUTH}/token`, {
      method: "POST",
      body: new URLSearchParams({ client_id: st.clientId, scope: SCOPE, ...params }),
    });
    const j = await res.json();
    if (!res.ok) {
      // An expired or revoked refresh token: only a new sign-in fixes it.
      if (j.error === "invalid_grant" || j.error === "interaction_required") put({ refresh: null, access: null, expired: true });
      throw new Error(j.error_description || j.error || res.status);
    }
    put({ access: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000, refresh: j.refresh_token || st.refresh, expired: false });
  }

  // Called once at boot: finishes a sign-in that came back with ?code=
  async function finishSignIn() {
    const q = new URLSearchParams(location.search);
    if (!q.has("state") || q.get("state") !== st.state) return;
    history.replaceState(null, "", redirectUri());
    const code = q.get("code");
    const verifier = st.verifier;
    put({ state: null, verifier: null });
    if (!code) return toast("ما اكتمل تسجيل الدخول في Microsoft");
    try {
      await token({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: verifier });
      put({ dirty: true });
      await sync(true);
    } catch (e) {
      console.warn(e);
      toast("ما قدرت أكمل الربط. تأكد من معرّف التطبيق ورابط الرجوع");
    }
  }

  let running = false;
  async function sync(loud) {
    if (running || !st.refresh || (!st.dirty && !loud)) return;
    // Never replace the file with an empty one (new phone, or after wiping).
    if (!Report.loggedDates(S).length) return loud ? toast("تم الربط. الملف ينرفع بعد أول مجموعة تسجلها") : undefined;
    if (!navigator.onLine) return loud ? toast("ما فيه اتصال. بيتحدث الملف لما يرجع النت") : undefined;
    running = true;
    const version = st.version || 0;
    try {
      await loadXLSX();
      if (!st.access || Date.now() > st.until) await token({ grant_type: "refresh_token", refresh_token: st.refresh });
      const body = XLSX.write(Report.buildWorkbook(XLSX, S), { bookType: "xlsx", type: "array" });
      const res = await fetch(FILE_URL, { method: "PUT", headers: { Authorization: `Bearer ${st.access}`, "Content-Type": XLSX_TYPE }, body });
      if (res.status === 423) throw new Error("locked");
      if (!res.ok) throw new Error(res.status);
      // Sets logged while uploading keep the file marked as behind.
      put({ lastSync: Date.now(), dirty: (st.version || 0) !== version, error: null });
      if (loud) toast("تحدّث ملف Excel في OneDrive");
    } catch (e) {
      console.warn("OneDrive sync failed", e);
      put({ error: e.message === "locked" ? "الملف مفتوح في Excel. أغلقه ثم حدّث" : "ما تحدّث الملف آخر مرة" });
      if (loud) toast(st.expired ? "انتهت الجلسة. سجّل دخولك من جديد" : st.error);
    } finally {
      running = false;
      if (ui.tab === "settings" && !ui.sheetEx) render();
    }
  }

  return {
    get state() {
      return st;
    },
    redirectUri,
    signIn,
    finishSignIn,
    sync,
    changed: () => st.clientId && put({ dirty: true, version: (st.version || 0) + 1 }),
    setClientId: (v) => put({ clientId: v.trim(), refresh: null, access: null, expired: false, error: null }),
    signOut: () => put({ refresh: null, access: null, expired: false, error: null, lastSync: null }),
  };
})();
