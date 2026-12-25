/* MCA APR privacy-first GA4 loader.
   Analytics is not loaded until a visitor explicitly accepts analytics.
   This control covers GA4 only; it is not a Google-certified CMP for advertising. */
(function () {
  "use strict";

  var measurementId = "G-DQDK0PDC05";
  var consentKey = "mcaAprAnalyticsConsentV1";
  if (window.__mcaAprConsentUiLoaded) return;
  window.__mcaAprConsentUiLoaded = true;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  // Set denied before any Google Analytics library can be requested.
  gtag("consent", "default", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    functionality_storage: "granted",
    security_storage: "granted"
  });

  function loadAnalytics() {
    if (window.__mcaAprGa4Loaded) return;
    window.__mcaAprGa4Loaded = true;
    gtag("consent", "update", { analytics_storage: "granted" });
    gtag("js", new Date());
    gtag("config", measurementId);
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(measurementId);
    document.head.appendChild(script);
  }

  function saveChoice(choice) {
    try { localStorage.setItem(consentKey, choice); } catch (e) {}
    if (choice === "accepted") {
      loadAnalytics();
    } else {
      // If a visitor changes a previous choice to reject, stop future GA requests.
      // Existing Google cookies can be removed by clearing this site's cookies.
      gtag("consent", "update", { analytics_storage: "denied" });
    }
    renderSettingsButton();
    closeBanner();
  }

  var style = document.createElement("style");
  style.textContent = [
    "#mca-consent-banner{position:fixed;z-index:2147483000;left:16px;right:16px;bottom:16px;max-width:760px;margin:0 auto;padding:18px;background:#101b2d;color:#f4f7fb;border:1px solid #34445d;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.4);font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}",
    "#mca-consent-banner h2{margin:0 0 7px;font-size:17px;color:#fff}",
    "#mca-consent-banner p{margin:0 0 14px;color:#d3dbea}",
    "#mca-consent-banner a{color:#70d9bc;text-decoration:underline}",
    "#mca-consent-banner .mca-consent-actions{display:flex;gap:9px;flex-wrap:wrap}",
    "#mca-consent-banner button,#mca-privacy-settings{border:1px solid #52708c;border-radius:8px;padding:10px 14px;font-weight:650;cursor:pointer;font:inherit}",
    "#mca-consent-accept{background:#34d399;color:#06251c;border-color:#34d399}",
    "#mca-consent-reject,#mca-privacy-settings{background:#17263b;color:#f4f7fb}",
    "#mca-privacy-settings{position:fixed;z-index:2147482999;left:12px;bottom:12px;font-size:12px;padding:7px 10px}",
    "@media(max-width:480px){#mca-consent-banner{left:8px;right:8px;bottom:8px;padding:14px}#mca-consent-banner .mca-consent-actions button{flex:1}}"
  ].join("");
  document.head.appendChild(style);

  var banner;
  function closeBanner() {
    if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
  }

  function renderSettingsButton() {
    if (document.getElementById("mca-privacy-settings")) return;
    var button = document.createElement("button");
    button.id = "mca-privacy-settings";
    button.type = "button";
    button.textContent = "Privacy settings";
    button.addEventListener("click", showBanner);
    document.body.appendChild(button);
  }

  function showBanner() {
    if (banner) return;
    banner = document.createElement("section");
    banner.id = "mca-consent-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-modal", "false");
    banner.setAttribute("aria-labelledby", "mca-consent-title");
    banner.innerHTML =
      '<h2 id="mca-consent-title">Your privacy choices</h2>' +
      '<p>MCA APR uses Google Analytics to understand site usage. Analytics is optional and stays off unless you choose “Accept analytics”. Calculator inputs and saved offers are not sent to Google Analytics. Read our <a href="/privacy-policy">Privacy Policy</a>.</p>' +
      '<div class="mca-consent-actions">' +
      '<button id="mca-consent-accept" type="button">Accept analytics</button>' +
      '<button id="mca-consent-reject" type="button">Reject analytics</button>' +
      '</div>';
    document.body.appendChild(banner);
    document.getElementById("mca-consent-accept").addEventListener("click", function () { saveChoice("accepted"); });
    document.getElementById("mca-consent-reject").addEventListener("click", function () { saveChoice("rejected"); });
  }

  function init() {
    var choice = null;
    try { choice = localStorage.getItem(consentKey); } catch (e) {}
    if (choice === "accepted") {
      loadAnalytics();
      renderSettingsButton();
    } else if (choice === "rejected") {
      renderSettingsButton();
    } else {
      showBanner();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();