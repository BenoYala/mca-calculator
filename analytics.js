/* Google Analytics 4 for MCA APR.
   Consent Mode defaults are region-specific: consent is denied in the EEA,
   UK and Switzerland until the site's Google-certified CMP records a choice.
   Other regions use the site's standard analytics configuration. */
(function () {
  "use strict";
  var measurementId = "G-DQDK0PDC05";
  if (window.__mcaAprGa4Loaded) return;
  window.__mcaAprGa4Loaded = true;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  gtag("consent", "default", {
    ad_storage: "granted",
    ad_user_data: "granted",
    ad_personalization: "granted",
    analytics_storage: "granted",
    functionality_storage: "granted",
    security_storage: "granted"
  });

  gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
    functionality_storage: "granted",
    security_storage: "granted",
    wait_for_update: 500
  }, {
    region: [
      "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
      "DE", "GR", "HU", "IS", "IE", "IT", "LV", "LI", "LT", "LU",
      "MT", "NL", "NO", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
      "GB", "CH"
    ]
  });

  gtag("js", new Date());
  gtag("config", measurementId);

  var script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
  document.head.appendChild(script);
})();
