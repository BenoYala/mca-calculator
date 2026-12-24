(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  function val(id) { var el = $(id); if (!el) return NaN; var v = parseFloat(el.value); return isFinite(v) ? v : NaN; }
  function filled(id) { var el = $(id); return !!el && el.value !== ""; }
  function setText(id, t) { var e = $(id); if (e) e.textContent = t; }
  function invalid(id, bad) { var e = $(id); if (e) e.setAttribute("aria-invalid", bad ? "true" : "false"); }
  function money(n) { return (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money0(n) { return (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 }); }
  function pct(n) { if (n >= 1000) return Math.round(n).toLocaleString("en-US") + "%"; return n.toFixed(1) + "%"; }
  function listen(ids, fn) {
    ids.forEach(function (id) {
      var e = $(id); if (!e) return;
      e.addEventListener(e.tagName === "SELECT" ? "change" : "input", fn);
    });
  }

  // Daily payments: 22 business days per month (264 per year, matching 22 payments per month). Weekly: 52 per year.
  var FREQ = {
    daily:  { perYear: 264, perMonth: 22,      unit: "business day", label: "Daily payment" },
    weekly: { perYear: 52,  perMonth: 52 / 12, unit: "week",         label: "Weekly payment" }
  };

  // Solve net = pay * (1 - (1 + r)^-n) / r for the periodic rate r.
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

  function mca(amount, factor, months, feePct, freqKey) {
    var f = FREQ[freqKey];
    var n = Math.max(1, Math.round(months * f.perMonth));
    var payback = amount * factor;
    var net = amount * (1 - feePct / 100);
    var pay = payback / n;
    var r = solveRate(net, pay, n);
    return { n: n, payback: payback, net: net, cost: payback - net, pay: pay,
             monthly: payback / months, apr: r * f.perYear * 100, perDollar: (payback - net) / net };
  }

  function loan(amount, aprPct, months, feePct) {
    var n = Math.round(months);
    var i = aprPct / 100 / 12;
    var pay = i === 0 ? amount / n : amount * i / (1 - Math.pow(1 + i, -n));
    var payback = pay * n;
    var net = amount * (1 - feePct / 100);
    var r = solveRate(net, pay, n);
    return { n: n, payback: payback, net: net, cost: payback - net, pay: pay,
             monthly: pay, apr: r * 12 * 100, perDollar: (payback - net) / net };
  }

  function mcaInputsBad(prefix) {
    var amount = val(prefix + "amount"), factor = val(prefix + "factor"), term = val(prefix + "term");
    var fee = val(prefix + "fee"); if (isNaN(fee)) fee = 0;
    var bad = {
      amount: !(amount > 0), factor: !(factor > 1 && factor <= 3),
      term: !(term >= 1 && term <= 36), fee: fee < 0 || fee >= 50
    };
    invalid(prefix + "amount", bad.amount && filled(prefix + "amount"));
    invalid(prefix + "factor", bad.factor && filled(prefix + "factor"));
    invalid(prefix + "term", bad.term && filled(prefix + "term"));
    invalid(prefix + "fee", bad.fee);
    return bad.amount || bad.factor || bad.term || bad.fee;
  }

  function resetButton(id, defaults, fn) {
    var b = $(id); if (!b) return;
    b.addEventListener("click", function () {
      Object.keys(defaults).forEach(function (k) { var e = $(k); if (e) e.value = defaults[k]; });
      fn();
      persistInputs();
    });
  }

  /* ------------------------------------------------ 1. payment & revenue share */
  function initPayment() {
    if (!$("pc-revenue")) return;
    var ids = ["pc-revenue", "pc-margin", "pc-amount", "pc-factor", "pc-term", "pc-fee", "pc-freq"];
    var outs = ["pc-share", "pc-pay", "pc-monthly", "pc-left", "pc-gp", "pc-apr", "pc-count", "pc-total"];

    function clear(msg) {
      outs.forEach(function (o) { setText(o, "—"); });
      $("pc-share").setAttribute("data-level", "none");
      $("pc-meter").style.width = "100%";
      setText("pc-msg", msg || "");
    }

    function update() {
      var rev = val("pc-revenue"), margin = val("pc-margin");
      var freqKey = $("pc-freq").value === "weekly" ? "weekly" : "daily";
      var badRev = !(rev > 0);
      var badMargin = filled("pc-margin") && !(margin > 0 && margin <= 100);
      invalid("pc-revenue", badRev && filled("pc-revenue"));
      invalid("pc-margin", badMargin);
      var badMca = mcaInputsBad("pc-");
      if (badRev || badMargin || badMca) {
        var any = filled("pc-revenue") || filled("pc-amount") || filled("pc-factor") || filled("pc-term");
        clear(any ? "Check your inputs: revenue above 0, factor rate 1.01 to 3, term 1 to 36 months, fees 0% to under 50%, margin 1% to 100%." : "");
        return;
      }
      var r = mca(val("pc-amount"), val("pc-factor"), val("pc-term"), isNaN(val("pc-fee")) ? 0 : val("pc-fee"), freqKey);
      var share = r.monthly / rev * 100;
      setText("pc-msg", "");
      setText("pc-share", pct(share));
      $("pc-share").setAttribute("data-level", "neutral");
      $("pc-meter").style.width = (100 - Math.min(100, share / 50 * 100)) + "%";
      setText("pc-pay", money(r.pay) + " / " + FREQ[freqKey].unit);
      setText("pc-monthly", money(r.monthly));
      setText("pc-left", money(rev - r.monthly));
      setText("pc-gp", filled("pc-margin") ? pct(r.monthly / (rev * margin / 100) * 100) : "Add a margin");
      setText("pc-apr", pct(r.apr));
      setText("pc-count", r.n.toLocaleString("en-US") + (freqKey === "daily" ? " business days" : " weeks"));
      setText("pc-total", money(r.payback));
    }
    listen(ids, update);
    resetButton("pc-reset", { "pc-revenue": "40000", "pc-margin": "30", "pc-amount": "50000", "pc-factor": "1.3", "pc-term": "6", "pc-fee": "0", "pc-freq": "daily" }, update);
    update();
  }

  /* ------------------------------------------------ 2. MCA vs loan */
  function initCompare() {
    if (!$("a-amount")) return;
    var ids = ["a-amount", "a-factor", "a-term", "a-fee", "a-freq", "b-amount", "b-apr", "b-term", "b-fee"];
    var rows = ["net", "payback", "cost", "pay", "monthly", "apr", "per"];

    function clear(msg) {
      rows.forEach(function (k) { setText("r-" + k + "-a", "—"); setText("r-" + k + "-b", "—"); });
      ["net", "payback", "cost", "monthly", "apr", "per"].forEach(function (k) { $("r-" + k + "-a").className = "num"; $("r-" + k + "-b").className = "num"; });
      setText("cmp-summary", "Enter both offers to compare them.");
      setText("cmp-msg", msg || "");
    }
    function mark(k, a, b, lowerWins) {
      var ea = $("r-" + k + "-a"), eb = $("r-" + k + "-b");
      ea.className = "num"; eb.className = "num";
      if (Math.abs(a - b) < 1e-9) return;
      var aWins = lowerWins ? a < b : a > b;
      (aWins ? ea : eb).className = "num win";
    }

    function update() {
      var badA = mcaInputsBad("a-");
      var amountB = val("b-amount"), aprB = val("b-apr"), termB = val("b-term");
      var feeB = val("b-fee"); if (isNaN(feeB)) feeB = 0;
      var bad = { amount: !(amountB > 0), apr: !(aprB >= 0 && aprB <= 200) || !filled("b-apr"), term: !(termB >= 1 && termB <= 120), fee: feeB < 0 || feeB >= 50 };
      invalid("b-amount", bad.amount && filled("b-amount"));
      invalid("b-apr", bad.apr && filled("b-apr"));
      invalid("b-term", bad.term && filled("b-term"));
      invalid("b-fee", bad.fee);
      if (badA || bad.amount || bad.apr || bad.term || bad.fee) {
        clear("Check your inputs. MCA: factor rate 1.01 to 3 and term 1 to 36 months. Loan: APR 0% to 200% and term 1 to 120 months. Fees 0% to under 50%.");
        return;
      }
      var freqKey = $("a-freq").value === "weekly" ? "weekly" : "daily";
      var a = mca(val("a-amount"), val("a-factor"), val("a-term"), isNaN(val("a-fee")) ? 0 : val("a-fee"), freqKey);
      var b = loan(amountB, aprB, termB, feeB);
      setText("cmp-msg", "");
      setText("r-net-a", money(a.net)); setText("r-net-b", money(b.net));
      setText("r-payback-a", money(a.payback)); setText("r-payback-b", money(b.payback));
      setText("r-cost-a", money(a.cost)); setText("r-cost-b", money(b.cost));
      setText("r-pay-a", money(a.pay) + " / " + FREQ[freqKey].unit); setText("r-pay-b", money(b.pay) + " / month");
      setText("r-monthly-a", money(a.monthly)); setText("r-monthly-b", money(b.monthly));
      setText("r-apr-a", pct(a.apr)); setText("r-apr-b", pct(b.apr));
      setText("r-per-a", "$" + a.perDollar.toFixed(2)); setText("r-per-b", "$" + b.perDollar.toFixed(2));
      mark("net", a.net, b.net, false);
      mark("payback", a.payback, b.payback, true);
      mark("cost", a.cost, b.cost, true);
      mark("monthly", a.monthly, b.monthly, true);
      mark("apr", a.apr, b.apr, true);
      mark("per", a.perDollar, b.perDollar, true);

      var diff = a.cost - b.cost;
      var s = "On these inputs the advance costs " + money0(Math.abs(diff)) + (diff > 0 ? " more" : " less") +
        " than the loan in total (" + money0(a.cost) + " vs " + money0(b.cost) + "), and the estimated APR is " +
        pct(a.apr) + " vs " + pct(b.apr) + ". The advance's monthly outflow is " + money0(a.monthly) +
        " vs " + money0(b.monthly) + " for the loan.";
      if (Math.abs(a.net - b.net) > 1) s += " Note that the two offers deliver different amounts of cash, so compare cost per $1 received as well.";
      setText("cmp-summary", s);
    }
    listen(ids, update);
    resetButton("cmp-reset", { "a-amount": "50000", "a-factor": "1.3", "a-term": "6", "a-fee": "0", "a-freq": "daily", "b-amount": "50000", "b-apr": "12", "b-term": "24", "b-fee": "0" }, update);
    update();
  }

  /* ------------------------------------------------ 3. payback period */
  function initPayback() {
    if (!$("pb-profit")) return;
    var ids = ["pb-amount", "pb-factor", "pb-term", "pb-fee", "pb-profit", "pb-delay"];
    var outs = ["pb-result", "pb-cost", "pb-repay", "pb-net", "pb-total-profit", "pb-breakeven", "pb-roi"];

    function clear(msg) {
      outs.forEach(function (o) { setText(o, "—"); });
      $("pb-result").setAttribute("data-level", "none");
      setText("pb-verdict", "");
      setText("pb-msg", msg || "");
    }

    function update() {
      var badMca = mcaInputsBad("pb-");
      var profit = val("pb-profit"), delay = val("pb-delay"); if (isNaN(delay)) delay = 0;
      var term = val("pb-term");
      var badProfit = !(profit >= 0) || !filled("pb-profit");
      var badDelay = delay < 0 || delay > term;
      invalid("pb-profit", badProfit && filled("pb-profit"));
      invalid("pb-delay", badDelay);
      if (badMca || badProfit || badDelay) {
        var any = filled("pb-amount") || filled("pb-factor") || filled("pb-term") || filled("pb-profit");
        clear(any ? "Check your inputs: factor rate 1.01 to 3, term 1 to 36 months, extra profit 0 or more, and a delay no longer than the term." : "");
        return;
      }
      var fee = isNaN(val("pb-fee")) ? 0 : val("pb-fee");
      var r = mca(val("pb-amount"), val("pb-factor"), term, fee, "daily");
      var earningMonths = Math.max(0, term - delay);
      var totalProfit = profit * earningMonths;
      var result = totalProfit - r.cost;
      var breakeven = profit > 0 ? delay + r.cost / profit : Infinity;

      setText("pb-msg", "");
      setText("pb-result", money0(result));
      $("pb-result").setAttribute("data-level", result >= 0 ? "low" : "high");
      setText("pb-cost", money(r.cost));
      setText("pb-repay", money(r.monthly) + " / month");
      setText("pb-net", money(r.net));
      setText("pb-total-profit", money(totalProfit));
      setText("pb-breakeven", isFinite(breakeven) ? breakeven.toFixed(1) + " months" : "Never");
      setText("pb-roi", pct(result / r.cost * 100));
      var verdict;
      if (!isFinite(breakeven)) verdict = "With no extra profit, the advance never covers its cost.";
      else if (breakeven <= term) verdict = "Under these assumptions the extra profit covers the advance's cost about " + breakeven.toFixed(1) + " months in, before the " + term + "-month term ends.";
      else verdict = "Under these assumptions the extra profit would only cover the advance's cost about " + breakeven.toFixed(1) + " months in, after the " + term + "-month term has ended, leaving a shortfall of " + money0(-result) + " by the end of the term.";
      setText("pb-verdict", verdict);
    }
    listen(ids, update);
    resetButton("pb-reset", { "pb-amount": "50000", "pb-factor": "1.3", "pb-term": "6", "pb-fee": "0", "pb-profit": "4000", "pb-delay": "1" }, update);
    update();
  }

  /* ------------------------------------------------ 5. invoice factoring */
  function initFactoring() {
    if (!$("fc-invoice")) return;
    var ids = ["fc-invoice", "fc-advance", "fc-days", "fc-type", "fc-rate", "fc-period", "fc-other"];
    var outs = ["fc-apr", "fc-advance-amt", "fc-fees", "fc-rebate", "fc-net", "fc-cost-pct", "fc-per-dollar", "fc-periods"];

    function clear(msg) {
      outs.forEach(function (o) { setText(o, "—"); });
      $("fc-apr").setAttribute("data-level", "none");
      setText("fc-note", "");
      setText("fc-msg", msg || "");
    }

    function update() {
      var inv = val("fc-invoice"), adv = val("fc-advance"), days = val("fc-days");
      var rate = val("fc-rate"), period = val("fc-period"), other = val("fc-other");
      if (isNaN(other)) other = 0;
      var type = $("fc-type").value;
      $("fc-period").disabled = (type === "flat");
      var bad = {
        inv: !(inv > 0), adv: !(adv >= 1 && adv <= 99), days: !(days >= 1 && days <= 365),
        rate: !(rate >= 0 && rate <= 50), period: type !== "flat" && !(period >= 1 && period <= 365),
        other: other < 0 || (inv > 0 && other >= inv)
      };
      invalid("fc-invoice", bad.inv && filled("fc-invoice"));
      invalid("fc-advance", bad.adv && filled("fc-advance"));
      invalid("fc-days", bad.days && filled("fc-days"));
      invalid("fc-rate", bad.rate && filled("fc-rate"));
      invalid("fc-period", bad.period);
      invalid("fc-other", bad.other);
      if (bad.inv || bad.adv || bad.days || bad.rate || bad.period || bad.other) {
        var any = filled("fc-invoice") || filled("fc-advance") || filled("fc-days") || filled("fc-rate");
        clear(any ? "Check your inputs: invoice above 0, advance 1% to 99%, 1 to 365 days, fee rate 0% to 50%, period 1 to 365 days." : "");
        return;
      }
      var advance = inv * adv / 100, periods, fee;
      if (type === "flat") { periods = null; fee = inv * rate / 100; }
      else if (type === "rounded") { periods = Math.ceil(days / period); fee = inv * rate / 100 * periods; }
      else { periods = days / period; fee = inv * rate / 100 * periods; }
      var fees = fee + other;
      var rebate = inv - advance - fees;
      setText("fc-msg", "");
      setText("fc-apr", pct(fees / advance * 365 / days * 100));
      $("fc-apr").setAttribute("data-level", "neutral");
      setText("fc-advance-amt", money(advance));
      setText("fc-fees", money(fees));
      setText("fc-rebate", money(rebate));
      setText("fc-net", money(inv - fees));
      setText("fc-cost-pct", pct(fees / inv * 100));
      setText("fc-per-dollar", "$" + (fees / advance).toFixed(3));
      setText("fc-periods", periods === null ? "One flat fee" : (type === "rounded" ? String(periods) : periods.toFixed(2)) + " × " + rate + "%");
      setText("fc-note", rebate < 0 ? "The fees are larger than the reserve held back, so the factor would bill you for the difference." : "");
    }
    listen(ids, update);
    resetButton("fc-reset", { "fc-invoice": "10000", "fc-advance": "85", "fc-days": "45", "fc-type": "rounded", "fc-rate": "1.5", "fc-period": "30", "fc-other": "0" }, update);
    update();
  }

  /* ------------------------------------------------ 6. business loan APR with fees */
  var LOAN_FREQ = {
    monthly: { ppy: 12,  pm: 1,       label: "Monthly payment", unit: "month" },
    weekly:  { ppy: 52,  pm: 52 / 12, label: "Weekly payment",  unit: "week" },
    daily:   { ppy: 264, pm: 22,      label: "Daily payment",   unit: "business day" }
  };
  function initLoanApr() {
    if (!$("bl-amount")) return;
    var ids = ["bl-amount", "bl-rate", "bl-term", "bl-freq", "bl-fee", "bl-fixed"];
    var outs = ["bl-apr", "bl-gap", "bl-pay", "bl-count", "bl-interest", "bl-fees", "bl-total", "bl-net", "bl-eff"];

    function clear(msg) {
      outs.forEach(function (o) { setText(o, "—"); });
      $("bl-apr").setAttribute("data-level", "none");
      setText("bl-msg", msg || "");
    }

    function update() {
      var A = val("bl-amount"), rate = val("bl-rate"), term = val("bl-term");
      var fee = val("bl-fee"), fixed = val("bl-fixed");
      if (isNaN(fee)) fee = 0; if (isNaN(fixed)) fixed = 0;
      var f = LOAN_FREQ[$("bl-freq").value] || LOAN_FREQ.monthly;
      var totalFees = A * fee / 100 + fixed;
      var bad = {
        A: !(A > 0), rate: !(rate >= 0 && rate <= 100), term: !(term >= 1 && term <= 120),
        fee: fee < 0 || fee >= 50, fixed: fixed < 0 || (A > 0 && fixed >= A),
        totalFees: A > 0 && totalFees >= A
      };
      invalid("bl-amount", bad.A && filled("bl-amount"));
      invalid("bl-rate", bad.rate && filled("bl-rate"));
      invalid("bl-term", bad.term && filled("bl-term"));
      invalid("bl-fee", bad.fee);
      invalid("bl-fixed", bad.fixed || bad.totalFees);
      if (bad.A || bad.rate || bad.term || bad.fee || bad.fixed || bad.totalFees) {
        var any = filled("bl-amount") || filled("bl-rate") || filled("bl-term");
        clear(any ? "Check your inputs: amount above 0, rate 0% to 100%, term 1 to 120 months, origination fee 0% to under 50%, and total fees below the loan amount." : "");
        return;
      }
      var n = Math.max(1, Math.round(term * f.pm));
      var i = rate / 100 / f.ppy;
      var pay = i === 0 ? A / n : A * i / (1 - Math.pow(1 + i, -n));
      var fees = A * fee / 100 + fixed;
      var net = A - fees;
      var total = pay * n;
      var r = solveRate(net, pay, n);
      var apr = r * f.ppy * 100;
      setText("bl-msg", "");
      setText("bl-apr", pct(apr));
      $("bl-apr").setAttribute("data-level", "neutral");
      setText("bl-gap", (apr - rate >= 0 ? "+" : "") + (apr - rate).toFixed(1) + " pts vs. stated rate");
      setText("bl-pay-label", f.label);
      setText("bl-pay", money(pay));
      setText("bl-count", n.toLocaleString("en-US") + " payments");
      setText("bl-interest", money(total - A));
      setText("bl-fees", money(fees));
      setText("bl-total", money(total));
      setText("bl-net", money(net));
      setText("bl-eff", pct((Math.pow(1 + r, f.ppy) - 1) * 100));
    }
    listen(ids, update);
    resetButton("bl-reset", { "bl-amount": "50000", "bl-rate": "12", "bl-term": "24", "bl-freq": "monthly", "bl-fee": "3", "bl-fixed": "0" }, update);
    update();
  }

  /* ------------------------------------------------ 7. equipment lease vs buy */
  function initLease() {
    if (!$("lv-price")) return;
    var ids = ["lv-price", "lv-down", "lv-apr", "lv-loan-term", "lv-lease-pay", "lv-lease-term", "lv-end", "lv-buyout", "lv-resale"];
    var outs = ["lv-buy-out", "lv-buy-net", "lv-lease-out", "lv-lease-net", "lv-implied", "lv-loan-pay"];

    function clear(msg) {
      outs.forEach(function (o) { setText(o, "—"); });
      setText("lv-head", "—");
      $("lv-head").setAttribute("data-level", "none");
      setText("lv-summary", "");
      setText("lv-msg", msg || "");
    }

    // monthly rate r with price = L * (1 - (1 + r)^-T) / r + R * (1 + r)^-T ; returns null if below the search floor
    function impliedRate(price, L, T, R) {
      function pv(r) { return Math.abs(r) < 1e-12 ? L * T + R : L * (1 - Math.pow(1 + r, -T)) / r + R * Math.pow(1 + r, -T); }
      var lo = -0.02, hi = 1, i, mid;
      if (pv(lo) < price) return null;
      if (pv(hi) > price) return NaN;
      for (i = 0; i < 300; i++) { mid = (lo + hi) / 2; if (pv(mid) > price) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    }

    function update() {
      var price = val("lv-price"), down = val("lv-down"), apr = val("lv-apr"), nLoan = val("lv-loan-term");
      var L = val("lv-lease-pay"), T = val("lv-lease-term"), buyout = val("lv-buyout"), resale = val("lv-resale");
      if (isNaN(down)) down = 0; if (isNaN(buyout)) buyout = 0; if (isNaN(resale)) resale = 0;
      var end = $("lv-end").value === "return" ? "return" : "buy";
      $("lv-buyout").disabled = (end === "return");
      var bad = {
        price: !(price > 0), down: down < 0 || down >= price, apr: !(apr >= 0 && apr <= 100),
        nLoan: !(nLoan >= 1 && nLoan <= 120), L: !(L > 0), T: !(T >= 1 && T <= 120),
        buyout: buyout < 0, resale: resale < 0
      };
      invalid("lv-price", bad.price && filled("lv-price"));
      invalid("lv-down", bad.down);
      invalid("lv-apr", bad.apr && filled("lv-apr"));
      invalid("lv-loan-term", bad.nLoan && filled("lv-loan-term"));
      invalid("lv-lease-pay", bad.L && filled("lv-lease-pay"));
      invalid("lv-lease-term", bad.T && filled("lv-lease-term"));
      invalid("lv-buyout", bad.buyout);
      invalid("lv-resale", bad.resale);
      var any = Object.keys(bad).some(function (k) { return bad[k]; });
      if (any) {
        var some = filled("lv-price") || filled("lv-lease-pay") || filled("lv-lease-term");
        clear(some ? "Check your inputs: price and lease payment above 0, down payment below the price, loan rate 0% to 100%, terms of 1 to 120 months." : "");
        return;
      }
      nLoan = Math.round(nLoan); T = Math.round(T);
      var fin = price - down, i = apr / 100 / 12;
      var pay = i === 0 ? fin / nLoan : fin * i / (1 - Math.pow(1 + i, -nLoan));
      var paid = pay * Math.min(nLoan, T);
      var bal = 0;
      if (nLoan > T) bal = i === 0 ? fin - pay * T : fin * Math.pow(1 + i, T) - pay * (Math.pow(1 + i, T) - 1) / i;
      var buyOut = down + paid + bal;
      var buyNet = buyOut - resale;
      var leaseOut = L * T + (end === "buy" ? buyout : 0);
      var leaseNet = leaseOut - (end === "buy" ? resale : 0);
      var resid = end === "buy" ? buyout : resale;
      var rm = impliedRate(price, L, T, resid);

      setText("lv-msg", "");
      var diff = leaseNet - buyNet;
      if (Math.abs(diff) < 1) { setText("lv-head", "About the same"); $("lv-head").setAttribute("data-level", "neutral"); }
      else if (diff > 0) { setText("lv-head", "Buying costs " + money0(diff) + " less"); $("lv-head").setAttribute("data-level", "neutral"); }
      else { setText("lv-head", "Leasing costs " + money0(-diff) + " less"); $("lv-head").setAttribute("data-level", "neutral"); }
      setText("lv-buy-out", money0(buyOut));
      setText("lv-buy-net", money0(buyNet));
      setText("lv-lease-out", money0(leaseOut));
      setText("lv-lease-net", money0(leaseNet));
      setText("lv-implied", rm === null ? "Below -24% (outside model range)" : (!isFinite(rm) ? "Above +1200% (outside model range)" : pct(rm * 12 * 100)));
      setText("lv-loan-pay", money(pay) + " / month");
      setText("lv-summary", "Over " + T + " months, buying has a net cost of " + money0(buyNet) + " and leasing " + money0(leaseNet) +
        ". The lease works out to an implied rate of " + (rm === null ? "below -24% (outside model range)" : (!isFinite(rm) ? "above +1200% (outside model range)" : pct(rm * 12 * 100))) + " per year, compared with your loan rate of " + pct(apr) + ".");
    }
    listen(ids, update);
    resetButton("lv-reset", { "lv-price": "60000", "lv-down": "6000", "lv-apr": "8", "lv-loan-term": "48", "lv-lease-pay": "1350", "lv-lease-term": "48", "lv-end": "buy", "lv-buyout": "5000", "lv-resale": "15000" }, update);
    update();
  }

  /* ------------------------------------------------ remember inputs and share link */
  var CALC_INPUTS = Array.prototype.slice.call(document.querySelectorAll(".calc input, .calc select")).filter(function (e) { return !!e.id; });
  var PAGE_KEY = "mca_last_" + location.pathname;

  function setField(el, v) {
    if (el.tagName === "SELECT") {
      var i;
      for (i = 0; i < el.options.length; i++) { if (el.options[i].value === v) { el.value = v; return; } }
    } else if (v === "" || isFinite(parseFloat(v))) {
      el.value = v;
    }
  }
  function restoreInputs() {
    if (!CALC_INPUTS.length) return;
    var vals = null, fromUrl = {}, has = false;
    try {
      var p = new URLSearchParams(location.search);
      CALC_INPUTS.forEach(function (e) { if (p.has(e.id)) { fromUrl[e.id] = p.get(e.id); has = true; } });
    } catch (e1) {}
    if (has) { vals = fromUrl; }
    else { try { vals = JSON.parse(localStorage.getItem(PAGE_KEY) || "null"); } catch (e2) {} }
    if (!vals || typeof vals !== "object") return;
    CALC_INPUTS.forEach(function (e) { if (vals[e.id] !== undefined) setField(e, String(vals[e.id])); });
  }
  function persistInputs() {
    if (!CALC_INPUTS.length) return;
    var o = {};
    CALC_INPUTS.forEach(function (e) { o[e.id] = e.value; });
    try { localStorage.setItem(PAGE_KEY, JSON.stringify(o)); } catch (e) {}
  }
  CALC_INPUTS.forEach(function (e) { e.addEventListener(e.tagName === "SELECT" ? "change" : "input", persistInputs); });

  function copyText(text, ok, fail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok, function () { fallback(); });
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); ok(); } catch (e) { fail(); }
      document.body.removeChild(ta);
    }
  }
  function flash(id, text) {
    var el = $(id); if (!el) return;
    el.textContent = text;
    clearTimeout(flash["t" + id]);
    flash["t" + id] = setTimeout(function () { el.textContent = ""; }, 3500);
  }
  function bindShare() {
    var btn = $("share-link");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var p = new URLSearchParams();
      CALC_INPUTS.forEach(function (e) { p.set(e.id, e.value); });
      var url = location.origin + location.pathname + "?" + p.toString();
      copyText(url, function () { flash("share-msg", "Link copied. Anyone who opens it sees these numbers."); },
                    function () { flash("share-msg", "Could not copy automatically."); });
    });
  }

  /* ------------------------------------------------ 4. interactive checklist */
  function initChecklist() {
    var list = $("ck-list");
    if (!list) return;
    var KEY = "mca_checklist_v1";
    var state = { funder: "", checks: {}, notes: {} };
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && typeof s === "object") { state.funder = s.funder || ""; state.checks = s.checks || {}; state.notes = s.notes || {}; }
    } catch (e) {}
    var boxes = Array.prototype.slice.call(list.querySelectorAll("input[data-ck]"));
    var notes = Array.prototype.slice.call(list.querySelectorAll("input[data-note]"));
    var funder = $("ck-funder");
    function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
    function progress() {
      var done = boxes.filter(function (b) { return b.checked; }).length;
      setText("ck-count", done + " of " + boxes.length + " checked");
      $("ck-fill").style.width = (done / boxes.length * 100) + "%";
    }
    funder.value = state.funder;
    funder.addEventListener("input", function () { state.funder = funder.value; save(); });
    boxes.forEach(function (b) {
      var id = b.getAttribute("data-ck");
      b.checked = !!state.checks[id];
      b.addEventListener("change", function () { state.checks[id] = b.checked; save(); progress(); });
    });
    notes.forEach(function (n) {
      var id = n.getAttribute("data-note");
      n.value = state.notes[id] || "";
      n.addEventListener("input", function () { state.notes[id] = n.value; save(); });
    });
    progress();

    $("ck-copy").addEventListener("click", function () {
      var lines = ["MCA offer checklist" + (state.funder ? " - " + state.funder : "")];
      boxes.forEach(function (b) {
        var item = b.closest(".ck-item");
        var q = item.querySelector(".ck-q").textContent;
        var note = state.notes[b.getAttribute("data-ck")];
        lines.push((b.checked ? "[x] " : "[ ] ") + q + (note ? " -> " + note : ""));
      });
      copyText(lines.join("\n"), function () { flash("ck-msg", "Summary copied."); }, function () { flash("ck-msg", "Could not copy automatically."); });
    });
    $("ck-print").addEventListener("click", function () { window.print(); });
    $("ck-clear").addEventListener("click", function () {
      if (!confirm("Clear all answers on this device?")) return;
      state = { funder: "", checks: {}, notes: {} };
      funder.value = "";
      boxes.forEach(function (b) { b.checked = false; });
      notes.forEach(function (n) { n.value = ""; });
      save(); progress();
    });
  }

  restoreInputs();
  bindShare();
  initPayment();
  initCompare();
  initPayback();
  initFactoring();
  initLoanApr();
  initLease();
  initChecklist();
})();
