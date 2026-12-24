(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  // Daily payments: 22 business days per month (264 per year, matching 22 payments per month). Weekly: 52 per year.
  var FREQ = {
    daily:  { perYear: 264, perMonth: 22,      label: "Daily payment" },
    weekly: { perYear: 52,  perMonth: 52 / 12, label: "Weekly payment" }
  };
  var INPUTS = ["amount", "factor", "term", "fee", "freq"];
  var DEFAULTS = { amount: "50000", factor: "1.3", term: "6", fee: "0", freq: "daily" };
  var OFFERS_KEY = "mca_offers_v1";
  var LAST_KEY = "mca_last_v1";
  var MAX_OFFERS = 10;

  function money(n) { return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money0(n) { return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 }); }
  function pct(n) {
    if (n >= 1000) return Math.round(n).toLocaleString("en-US") + "%";
    return n.toFixed(1) + "%";
  }

  // storage helpers (may be unavailable in private mode)
  function readStore(key) { try { return JSON.parse(localStorage.getItem(key) || "null"); } catch (e) { return null; } }
  function writeStore(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } }

  // Solve net = pay * (1 - (1 + r)^-n) / r for the periodic rate r (bisection).
  function solveRate(net, pay, n) {
    if (pay * n <= net) return 0;
    var lo = 0, hi = 10, i, r, pv;
    for (i = 0; i < 300; i++) {
      r = (lo + hi) / 2;
      pv = pay * (1 - Math.pow(1 + r, -n)) / r;
      if (pv > net) lo = r; else hi = r;
    }
    return (lo + hi) / 2;
  }

  function compute(amount, factor, months, feePct, freqKey) {
    var f = FREQ[freqKey];
    var n = Math.max(1, Math.round(months * f.perMonth));
    var payback = amount * factor;
    var net = amount * (1 - feePct / 100);
    var cost = payback - net;
    var pay = payback / n;
    var r = solveRate(net, pay, n);
    return {
      n: n, r: r, payback: payback, net: net, cost: cost, pay: pay,
      apr: r * f.perYear * 100,
      eff: (Math.pow(1 + r, f.perYear) - 1) * 100,
      flat: (cost / net) / (months / 12) * 100,
      perDollar: cost / net
    };
  }

  // Month-by-month split of payments into principal and cost (accounting view at the solved rate).
  function schedule(res, months, perMonth) {
    var rows = [], bal = res.net, k = 0, M = Math.ceil(months), m, end, interest, princ, row;
    for (m = 1; m <= M; m++) {
      end = (m === M) ? res.n : Math.min(res.n, Math.round(m * perMonth));
      row = { m: m, count: 0, paid: 0, cost: 0, princ: 0, bal: 0 };
      while (k < end) {
        interest = bal * res.r; princ = res.pay - interest; bal -= princ;
        row.cost += interest; row.princ += princ; row.paid += res.pay; row.count++; k++;
      }
      row.bal = Math.max(0, bal);
      rows.push(row);
    }
    return rows;
  }

  var els = {
    amount: $("amount"), factor: $("factor"), term: $("term"),
    fee: $("fee"), freq: $("freq"),
    apr: $("apr"), meter: $("meter-cover"), msg: $("msg"),
    payback: $("payback"), cost: $("cost"), net: $("net"),
    pay: $("pay"), payLabel: $("pay-label"), count: $("count"),
    eff: $("eff"), flat: $("flat"), perDollar: $("per-dollar"),
    got: $("bar-got"), costBar: $("bar-cost"), legendGot: $("lg-got"), legendCost: $("lg-cost")
  };
  if (!els.amount) return;

  var current = null; // last valid result + inputs

  function setInvalid(el, bad) { el.setAttribute("aria-invalid", bad ? "true" : "false"); }
  function clearSchedule() { var b = $("sched-body"); if (b) b.textContent = ""; }

  function empty(message) {
    current = null;
    els.apr.textContent = "—";
    els.apr.setAttribute("data-level", "none");
    els.meter.style.width = "100%";
    ["payback", "cost", "net", "pay", "count", "eff", "flat", "perDollar"].forEach(function (k) { els[k].textContent = "—"; });
    els.got.style.width = "0%"; els.costBar.style.width = "0%";
    els.legendGot.textContent = "You receive";
    els.legendCost.textContent = "Cost of the advance";
    els.msg.textContent = message || "";
    clearSchedule();
  }

  function cell(tag, text, cls) {
    var c = document.createElement(tag);
    c.textContent = text;
    if (cls) c.className = cls;
    return c;
  }

  function renderSchedule(res, months, freqKey) {
    var body = $("sched-body");
    if (!body) return;
    body.textContent = "";
    var rows = schedule(res, months, FREQ[freqKey].perMonth);
    var tp = 0, tc = 0, tpr = 0;
    rows.forEach(function (r) {
      var tr = document.createElement("tr");
      tr.appendChild(cell("th", String(r.m)));
      tr.appendChild(cell("td", String(r.count), "num"));
      tr.appendChild(cell("td", money0(r.paid), "num"));
      tr.appendChild(cell("td", money0(r.princ), "num"));
      tr.appendChild(cell("td", money0(r.cost), "num"));
      tr.appendChild(cell("td", money0(r.bal), "num"));
      body.appendChild(tr);
      tp += r.paid; tc += r.cost; tpr += r.princ;
    });
    var tot = document.createElement("tr");
    tot.className = "total";
    tot.appendChild(cell("th", "Total"));
    tot.appendChild(cell("td", String(res.n), "num"));
    tot.appendChild(cell("td", money0(tp), "num"));
    tot.appendChild(cell("td", money0(tpr), "num"));
    tot.appendChild(cell("td", money0(tc), "num"));
    tot.appendChild(cell("td", "", "num"));
    body.appendChild(tot);
  }

  function snapshotInputs() {
    var o = {};
    INPUTS.forEach(function (id) { o[id] = els[id].value; });
    return o;
  }

  function update() {
    var amount = parseFloat(els.amount.value);
    var factor = parseFloat(els.factor.value);
    var months = parseFloat(els.term.value);
    var fee = parseFloat(els.fee.value);
    if (isNaN(fee)) fee = 0;
    var freqKey = els.freq.value === "weekly" ? "weekly" : "daily";

    writeStore(LAST_KEY, snapshotInputs());

    var badAmount = !(amount > 0);
    var badFactor = !(factor > 1 && factor <= 3);
    var badTerm = !(months >= 1 && months <= 36);
    var badFee = fee < 0 || fee >= 50;
    setInvalid(els.amount, badAmount && els.amount.value !== "");
    setInvalid(els.factor, badFactor && els.factor.value !== "");
    setInvalid(els.term, badTerm && els.term.value !== "");
    setInvalid(els.fee, badFee);

    if (badAmount || badFactor || badTerm || badFee) {
      var m = "Enter an amount above 0, a factor rate between 1.01 and 3, a term of 1 to 36 months, and fees from 0% to under 50%.";
      if (els.amount.value === "" && els.factor.value === "" && els.term.value === "") m = "";
      empty(m);
      return;
    }

    var res = compute(amount, factor, months, fee, freqKey);
    current = { res: res, amount: amount, factor: factor, months: months, fee: fee, freq: freqKey };
    els.msg.textContent = "";
    els.apr.textContent = pct(res.apr);
    els.apr.setAttribute("data-level", res.apr < 36 ? "low" : (res.apr < 100 ? "mid" : "high"));
    els.meter.style.width = (100 - Math.min(100, res.apr / 300 * 100)) + "%";

    els.payback.textContent = money(res.payback);
    els.cost.textContent = money(res.cost);
    els.net.textContent = money(res.net);
    els.payLabel.textContent = FREQ[freqKey].label;
    els.pay.textContent = money(res.pay);
    els.count.textContent = res.n.toLocaleString("en-US") + (freqKey === "daily" ? " business days" : " weeks");
    els.eff.textContent = pct(res.eff);
    els.flat.textContent = pct(res.flat);
    els.perDollar.textContent = "$" + res.perDollar.toFixed(2);

    var gotPct = Math.max(0, Math.min(100, res.net / res.payback * 100));
    els.got.style.width = gotPct + "%";
    els.costBar.style.width = (100 - gotPct) + "%";
    els.legendGot.textContent = "You receive " + money0(res.net);
    els.legendCost.textContent = "Cost " + money0(res.cost);

    renderSchedule(res, months, freqKey);
  }

  /* ---------------- restore: URL params > last used > defaults ---------------- */
  function applyValues(values) {
    INPUTS.forEach(function (id) {
      if (values[id] === undefined || values[id] === null) return;
      var el = els[id], v = String(values[id]);
      if (el.tagName === "SELECT") {
        var ok = false, i;
        for (i = 0; i < el.options.length; i++) if (el.options[i].value === v) ok = true;
        if (ok) el.value = v;
      } else if (v === "" || isFinite(parseFloat(v))) {
        el.value = v;
      }
    });
  }
  (function restore() {
    var fromUrl = {}, has = false;
    try {
      var p = new URLSearchParams(location.search);
      INPUTS.forEach(function (id) { if (p.has(id)) { fromUrl[id] = p.get(id); has = true; } });
    } catch (e) {}
    if (has) { applyValues(fromUrl); return; }
    var last = readStore(LAST_KEY);
    if (last && typeof last === "object") applyValues(last);
  })();

  INPUTS.forEach(function (id) { els[id].addEventListener(id === "freq" ? "change" : "input", update); });

  /* ---------------- buttons ---------------- */
  var actMsg = $("act-msg");
  var actTimer;
  function say(text) {
    if (!actMsg) return;
    actMsg.textContent = text;
    clearTimeout(actTimer);
    actTimer = setTimeout(function () { actMsg.textContent = ""; }, 3500);
  }

  var reset = $("reset");
  if (reset) reset.addEventListener("click", function () { applyValues(DEFAULTS); update(); say("Example restored."); });

  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { say("Could not copy. Long-press the address bar to copy the link."); }
    document.body.removeChild(ta);
  }
  var share = $("share");
  if (share) share.addEventListener("click", function () {
    var p = new URLSearchParams();
    INPUTS.forEach(function (id) { p.set(id, els[id].value); });
    var url = location.origin + location.pathname + "?" + p.toString();
    var done = function () { say("Link copied. Anyone who opens it sees these numbers."); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { fallbackCopy(url, done); });
    else fallbackCopy(url, done);
  });


  /* ---------------- printable offer report (local-only MVP) ---------------- */
  var reportBtn = $("report");
  function reportEscape(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];
    });
  }
  function buildReport() {
    if (!current) { say("Enter valid offer details before creating a report."); return; }
    var c = current, r = c.res, name = ($("offer-name").value || "MCA offer").trim();
    var rows = schedule(r, c.months, FREQ[c.freq].perMonth);
    var fmt = function (n) { return "$" + n.toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2}); };
    var rate = function (n) { return (n >= 1000 ? Math.round(n).toLocaleString("en-US") : n.toFixed(1)) + "%"; };
    var scheduleRows = rows.map(function (row) {
      return "<tr><td>" + row.m + "</td><td>" + row.count + "</td><td>" + fmt(row.paid) + "</td><td>" + fmt(row.princ) + "</td><td>" + fmt(row.cost) + "</td><td>" + fmt(row.bal) + "</td></tr>";
    }).join("");
    var now = new Date();
    var stamp = now.toLocaleString("en-US", {dateStyle:"medium", timeStyle:"short", timeZone:"UTC"}) + " UTC";
    var paymentLabel = c.freq === "daily" ? "business days" : "weeks";
    var popup = window.open("", "_blank");
    if (!popup) { say("Allow pop-ups for this site, then create the report again."); return; }
    var doc = "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>MCA Offer Analysis - " + reportEscape(name) + "</title><style>" +
      "body{font:14px/1.5 Arial,sans-serif;color:#172033;margin:36px auto;max-width:900px;padding:0 24px}h1{font-size:26px;margin:0}h2{font-size:17px;margin:26px 0 8px;border-bottom:1px solid #ccd3df;padding-bottom:6px}.muted{color:#596579}.top{display:flex;justify-content:space-between;gap:20px;border-bottom:3px solid #1c9b78;padding-bottom:16px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0}.card{border:1px solid #d7deea;border-radius:8px;padding:12px}.card span{display:block;color:#596579;font-size:12px}.card strong{font-size:20px}.highlight{background:#f0f8f5}.big{font-size:32px;color:#13795b;font-weight:700}table{width:100%;border-collapse:collapse;font-size:12px}th,td{padding:8px 6px;border-bottom:1px solid #dfe4ec;text-align:right}th:first-child,td:first-child{text-align:left}th{background:#f3f6fa}.note{background:#f4f6f9;padding:12px;border-radius:8px;font-size:12px}.actions{margin:20px 0}.actions button{padding:10px 16px;background:#13795b;color:#fff;border:0;border-radius:6px;font-weight:bold}@media(max-width:600px){body{margin:16px auto;padding:0 12px}.grid{grid-template-columns:repeat(2,1fr)}.big{font-size:26px}}@media print{body{margin:0;max-width:none}.actions{display:none}.card,.note{break-inside:avoid}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid} @page{size:letter;margin:14mm}}" +
      "</style></head><body><div class='top'><div><div class='muted'>MCA APR · OFFER ANALYSIS</div><h1>" + reportEscape(name) + "</h1><div class='muted'>Prepared " + reportEscape(stamp) + "</div></div><div class='muted'>Illustrative estimate<br>Not a lender quote</div></div>" +
      "<h2>Estimated cost</h2><div class='big'>" + rate(r.apr) + " estimated APR</div><div class='grid'>" +
      "<div class='card'><span>Net funds received</span><strong>" + fmt(r.net) + "</strong></div><div class='card'><span>Total payback</span><strong>" + fmt(r.payback) + "</strong></div><div class='card'><span>Total financing cost</span><strong>" + fmt(r.cost) + "</strong></div>" +
      "<div class='card'><span>Scheduled payment</span><strong>" + fmt(r.pay) + "</strong></div><div class='card'><span>Number of payments</span><strong>" + r.n + "</strong></div><div class='card'><span>Effective annual rate</span><strong>" + rate(r.eff) + "</strong></div>" +
      "</div><h2>Offer inputs</h2><table><tbody><tr><th>Advance amount before fees</th><td>" + fmt(c.amount) + "</td></tr><tr><th>Factor rate</th><td>" + c.factor.toFixed(3) + "</td></tr><tr><th>Term</th><td>" + c.months + " months</td></tr><tr><th>Upfront fees</th><td>" + c.fee.toFixed(2) + "% (" + fmt(c.amount*c.fee/100) + ")</td></tr><tr><th>Payment frequency</th><td>" + (c.freq==="daily"?"Daily":"Weekly") + "</td></tr><tr><th>Cost per $1 received</th><td>$" + r.perDollar.toFixed(2) + "</td></tr><tr><th>Flat annualized cost (not APR)</th><td>" + rate(r.flat) + "</td></tr></tbody></table>" +
      "<h2>Estimated repayment schedule</h2><p class='muted'>Monthly allocation using the calculator's equal-payment model. The principal/cost split is an accounting estimate, not the contract's legal balance.</p><table><thead><tr><th>Month</th><th>Payments</th><th>Total paid</th><th>Principal</th><th>Estimated cost</th><th>Remaining balance</th></tr></thead><tbody>" + scheduleRows + "</tbody></table>" +
      "<h2>Method and limitations</h2><div class='note'>This estimate assumes equal payments and solves for the periodic rate that makes the present value of the payments equal to net funds received after upfront fees. Daily payments assume 22 business days per month (264 per year); weekly payments assume 52 per year. Actual costs may differ if payments vary with sales, dates differ, additional fees apply, or the contract uses different terms. Review the agreement and obtain the complete fee and payment schedule before making a decision. This report is educational and is not financial, legal, tax, or lending advice. Calculations run in your browser; this report is generated locally and is not uploaded to MCA APR.</div>" +
      "<div class='actions'><button onclick='window.print()'>Print / Save as PDF</button></div><p class='muted'>mca-apr.com · Generated locally in your browser</p></body></html>";
    popup.document.open(); popup.document.write(doc); popup.document.close();
    say("Report opened. Choose Print, then Save as PDF.");
  }
  if (reportBtn) reportBtn.addEventListener("click", buildReport);

  /* ---------------- saved offers ---------------- */
  var offers = [];
  function loadOffers() { var o = readStore(OFFERS_KEY); offers = Array.isArray(o) ? o : []; }

  function renderOffers() {
    var body = $("saved-body"), wrap = $("saved-wrap"), emptyEl = $("saved-empty"), clearBtn = $("clear-all");
    if (!body) return;
    body.textContent = "";
    wrap.style.display = offers.length ? "" : "none";
    emptyEl.style.display = offers.length ? "none" : "";
    clearBtn.style.display = offers.length ? "" : "none";
    var minApr = Infinity;
    offers.forEach(function (o) { if (o.apr < minApr) minApr = o.apr; });
    offers.forEach(function (o, idx) {
      var tr = document.createElement("tr");
      tr.appendChild(cell("th", o.name));
      tr.appendChild(cell("td", pct(o.apr), "num" + (offers.length > 1 && o.apr === minApr ? " win" : "")));
      tr.appendChild(cell("td", money0(o.cost), "num"));
      tr.appendChild(cell("td", money0(o.amount), "num"));
      tr.appendChild(cell("td", Number(o.factor).toFixed(2), "num"));
      tr.appendChild(cell("td", o.term + " mo", "num"));
      var act = document.createElement("td");
      act.className = "num";
      var load = document.createElement("button");
      load.type = "button"; load.className = "mini"; load.textContent = "Load";
      load.addEventListener("click", function () {
        applyValues({ amount: o.amount, factor: o.factor, term: o.term, fee: o.fee, freq: o.freq });
        update();
        var calc = $("calculator"); if (calc && calc.scrollIntoView) calc.scrollIntoView({ behavior: "smooth" });
      });
      var del = document.createElement("button");
      del.type = "button"; del.className = "mini danger"; del.textContent = "Delete";
      del.setAttribute("aria-label", "Delete " + o.name);
      del.addEventListener("click", function () { offers.splice(idx, 1); writeStore(OFFERS_KEY, offers); renderOffers(); });
      act.appendChild(load); act.appendChild(del);
      tr.appendChild(act);
      body.appendChild(tr);
    });
  }

  var saveBtn = $("save");
  if (saveBtn) saveBtn.addEventListener("click", function () {
    if (!current) { say("Enter a valid offer first."); return; }
    if (offers.length >= MAX_OFFERS) { say("You can keep up to " + MAX_OFFERS + " offers. Delete one first."); return; }
    var nameEl = $("offer-name");
    var name = (nameEl.value || "").trim().slice(0, 40) || ("Offer " + (offers.length + 1));
    offers.push({
      name: name, amount: current.amount, factor: current.factor, term: current.months,
      fee: current.fee, freq: current.freq, apr: current.res.apr, cost: current.res.cost
    });
    if (!writeStore(OFFERS_KEY, offers)) { offers.pop(); say("Saving is not available in this browser (private mode?)."); return; }
    nameEl.value = "";
    renderOffers();
    say("Saved on this device. Scroll down to compare your offers.");
  });
  var clearAll = $("clear-all");
  if (clearAll) clearAll.addEventListener("click", function () {
    if (!confirm("Delete all saved offers from this device?")) return;
    offers = []; writeStore(OFFERS_KEY, offers); renderOffers();
  });

  loadOffers();
  renderOffers();
  update();
})();
