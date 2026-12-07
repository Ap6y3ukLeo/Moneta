"use strict";
window.LISTING_MEDIA = {
  providers: {
    "Яндекс": "v2/providers/yandex.png",
    "Авито": "v2/providers/avito.png",
    "Мир квартир": "v2/providers/mirk.png",
    "БН.ру": "v2/providers/bn.png",
    "Циан": "v2/providers/cian.png",
  },
  bank: {
    "Альфа-Банк": "v2/banks/bank-1.png",
    "ВТБ": "v2/banks/bank-2.png",
    "Газпромбанк": "v2/banks/bank-3.png",
    "Банк ДОМ.РФ": "v2/banks/bank-4.png",
    "Россельхозбанк": "v2/banks/bank-5.png",
    "ОТП Банк": "v2/banks/bank-6.png",
    "Т-Банк": "v2/banks/bank-7.png",
  },
};
const market = {
  fx: { items: [], meta: {} },
  crypto: { items: [], meta: {}, provider: "Bybit" },
  metals: { items: [], meta: {} },
  stocks: { items: [], meta: {} },
  bonds: { items: [], meta: {} },
  keyRate: { value: null, meta: {} },
};
const deposits = { items: [], keyRate: { value: null, meta: {} }, meta: {} };
const realty = { items: [], stats: { moscow: null, russia: null }, sources: [], meta: {} };
const cardsMeta = { note: "", updated: "" };
const textsData = { items: {} };
const metadata = {
  names: {},
  market: { updated: { fx: "", crypto: "", metals: "", stocks: "" } },
  deposits: { updated: "" },
  realty: { updated: "" },
};
const histories = {};
const historyRequests = new Map();
const loadedState = { market: false, deposits: false, realty: false, cards: false };
const $ = (selector, root = document) => root.querySelector(selector);
const main = $("#main"),
  dialog = $("#panel"),
  bodyPanel = $("#panel-content");
// Keep the pressed colour visible while a finger is down, including on newly rendered controls.
let pressedAction, actionPointer;
function releaseAction(event) {
  if (event.pointerId != null && event.pointerId !== actionPointer) return;
  pressedAction?.removeAttribute("data-touch-pressed");
  pressedAction = null;
  actionPointer = null;
}
document.addEventListener("pointerdown", event => {
  if (!event.isPrimary || event.pointerType !== "touch") return;
  const control = event.target.closest("a[href],button");
  if (!control || control.disabled) return;
  pressedAction?.removeAttribute("data-touch-pressed");
  pressedAction = control;
  actionPointer = event.pointerId;
  control.setAttribute("data-touch-pressed", "");
}, {capture:true, passive:true});
for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
  document.addEventListener(type, releaseAction, {capture:true, passive:true});
}
window.addEventListener("blur", releaseAction);

const nav = {
  home: "Главная",
  fx: "Валюта",
  crypto: "Криптовалюта",
  metals: "Металлы",
  stocks: "Акции",
  deposits: "Вклады",
  accounts: "Счета",
  realty: "Недвижимость",
};
const icons = {
  fx: '<path d="M5 8h14m-4-4 4 4-4 4M19 16H5l4 4m-4-4 4-4"/>',
  deposits: '<path d="m3 9 9-6 9 6H3Zm2 11h14M6 11v5m6-5v5m6-5v5"/>',
  crypto:
    '<circle cx="12" cy="12" r="9"/><path d="M9 7h4a2.5 2.5 0 0 1 0 5H9m0 0h5a2.5 2.5 0 0 1 0 5H9V7m2-2v2m3-2v2m-3 10v2m3-2v2"/>',
  metals: '<path d="M8 5h8l3 6H5l3-6ZM4 13h7l2 6H2l2-6Zm9 0h7l2 6h-7"/>',
  stocks: '<path d="M3 4v16h18M6 15l4-5 4 2 6-7"/>',
  realty: '<path d="m3 11 9-8 9 8M6 10v10h12V10m-8 10v-6h4v6"/>',
  rate: '<path d="m6 18 12-12"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  settings:
    '<path d="M3 7h4m5 0h9M3 17h10m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  gold: '<path d="m6 8 10-2 4 8-14 3-3-3 3-6Z"/><path d="m6 8 3 3 11-2m-11 2-3 6"/>',
};
const svgIcon = (k) =>
  `<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">${icons[k] || ""}</svg>`;
const esc = (v) =>
  String(v ?? "").replace(
    /[<>&"']/g,
    (c) =>
      ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const safeUrl = (v) => {
  try {
    const url = new URL(v);
    return ["https:", "http:"].includes(url.protocol) ? esc(url.href) : "";
  } catch {
    return "";
  }
};
const finite = (v) => v != null && Number.isFinite(Number(v));
const fmt = (v, d = 2, min = 0) =>
  finite(v)
    ? Number(v).toLocaleString("ru-RU", {
        minimumFractionDigits: min,
        maximumFractionDigits: d,
      })
    : "—";
const money = (v, d = 0) => (finite(v) ? `${fmt(v, d, d)} ₽` : "—");
const decimalDate = (v, long = false) => {
  if (!v) return "дата не указана";
  const date = new Date(
    typeof v === "string" && /^\d{4}-\d\d-\d\dT00:00:00$/.test(v)
      ? v.slice(0, 10)
      : v,
  );
  return Number.isFinite(+date)
    ? date
        .toLocaleDateString("ru-RU", {
          timeZone: "Europe/Moscow",
          day: "numeric",
          month: long ? "long" : "short",
          ...(long ? { year: "numeric" } : {}),
        })
        .replace(/\s*г\.$/, "")
        .replace(/\.$/, "")
    : "дата не указана";
};
const signed = (v) =>
  finite(v) ? `${v < 0 ? "−" : v > 0 ? "+" : ""}${fmt(Math.abs(v), 2)}%` : "—";
const change = (v, period = "") =>
  `<span class="${v < 0 ? "negative" : "positive"}">${signed(v)}</span>${period ? ` <span class="faint">${period}</span>` : ""}`;
const sourceName = (s) =>
  s === "open.er-api"
    ? "ExchangeRate"
    : s === "MOEX"
      ? "Мосбиржа"
      : s === "CBR"
        ? "ЦБ РФ"
        : s;
const symb = (key, sign) =>
  `<span aria-hidden="true" class="token ${key}">${sign}</span>`;
const link = (k) => `#/${k === "home" ? "" : k}`;
const listType = {
  fx: "fx",
  metals: "metal",
  crypto: "crypto",
  stocks: "stock",
};
const byType = {
  fx: market.fx.items,
  metal: market.metals.items,
  stock: market.stocks.items,
  bond: market.bonds.items,
  crypto: market.crypto.items,
};
const itemId = (t, x) => (t === "fx" ? x.code : x.id);
const getAsset = (t, id) => byType[t]?.find((x) => itemId(t, x) === id);
const getName = (t, x) =>
  metadata.names[`${t}:${itemId(t, x)}`] || x.name || x.code || x.ticker;
const unitSymbol = { USD: "$", RUB: "₽", EUR: "€", CNY: "¥", "%": "%" };
function fxRateOn(stamp) {
  if (state.cryptoUnit === "USD") return 1;
  const day = String(stamp || "").slice(0, 10);
  const rubles = (code) => {
    const pts = histories["fx:" + code]?.points;
    if (!pts?.length) return null;
    if (!day) return pts.at(-1)?.c ?? null;
    return pts.findLast((p) => p.t <= day)?.c ?? pts.at(-1)?.c ?? null;
  };
  return rubles("USD") ?? getAsset("fx", "USD")?.value ?? null;
}
function historyFor(key,detail=false){
  const source=histories[key];
  if(!source?.points)return null;
  let points=source.points.filter(p=>finite(p.c) && Number.isFinite(Date.parse(p.t)));
  let unit=source.unit, name=source.source || "";
  if(key.startsWith("crypto:")){
    const stamp = metadata.market.updated.crypto;
    if(stamp && Number.isFinite(Date.parse(stamp))){
      points=points.filter(p=>Date.parse(p.t)<=Date.parse(stamp));
    }
    if(state.cryptoUnit!=="USD"){
      points=points.flatMap(p=>{
        const rate=fxRateOn(p.t);
        return rate?[{...p,c:p.c*rate}]:[];
      });
      unit=state.cryptoUnit;
      name=(name ? name + " и " : "") + "ЦБ РФ";
    }
  }else if(detail && key.startsWith("metal:") && page==="metals" && state.metalUnit==="oz"){
    points=points.map(p=>({...p,c:p.c*31.1034768}));
    unit="RUB/oz";
  }
  if(points.length<2 || !points.some(p=>p.t!==points[0].t))return null;
  return {...source,source:name,unit,points};
}
async function ensureHistory(key) {
  if (histories[key]?.points?.length >= 2) return histories[key];
  if (historyRequests.has(key)) return historyRequests.get(key);
  const sep = key.indexOf(":");
  if (sep < 0) return null;
  const kind = key.slice(0, sep), id = key.slice(sep + 1);
  if (!["fx", "metal", "crypto", "stock", "bond"].includes(kind)) return null;
  const promise = (async () => {
    try {
      const res = await fetch(`/api/history?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}&range=1y`, { cache: "no-store" });
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.points?.length >= 2) {
        histories[key] = data;
        return data;
      }
    } catch {}
    return null;
  })().finally(() => historyRequests.delete(key));
  historyRequests.set(key, promise);
  return promise;
}
function dailyPercent(t, x) {
  if (t !== "crypto" || state.cryptoUnit === "USD" || !finite(x.change24h))
    return x.change24h;
  const stamp = metadata.market.updated.crypto;
  const yesterday = new Date(Date.parse(stamp) - 86400000).toISOString();
  const todayRate = fxRateOn(stamp),
    priorRate = fxRateOn(yesterday);
  return todayRate && priorRate
    ? (((1 + x.change24h / 100) * todayRate) / priorRate - 1) * 100
    : null;
}
const getValue = (t, x) => {
  if (t === "fx") return `${fmt(x.value, x.value < 1 ? 4 : 2)} ₽`;
  if (t === "metal") return `${money(x.price, 2)}/г`;
  if (t === "crypto" && state.cryptoUnit !== "USD") {
    const price = x.price * fxRateOn(metadata.market.updated.crypto);
    return `${fmt(price, price < 1 ? 5 : 2)} ${unitSymbol[state.cryptoUnit]}`;
  }
  if (t === "crypto" || x.currency === "USD")
    return `${fmt(x.price, x.price < 1 ? 5 : 2)} $`;
  return money(x.price, 2);
};
const state = {
  cryptoUnit: "USD",
  metalUnit: "gram", exchange: "", stocksTab: "stocks", propertyView: "cards", sparks:true,
  bank:"",depositSort:"rate",depositView:"list",depositTrend:false,realtyTrend:false,
  fxCode: "USD", fxAmount: "100", fxFromRub: false,
  detailPeriod: 30,
  city: "",
  rooms: "",
  reSource: "",
  seller: "",
  sort: "",
  limit: 30,
  amount: 500000,
  months: 12,
  term: false,
  asset: null,
};
try {
  state.cryptoUnit = localStorage.getItem("monetka.crypto.unit") === "RUB" ? "RUB" : "USD";
} catch {}
let page = "home",
  lastPage = "",
  trigger = null;
const reduced = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
document.addEventListener(
  "pointerdown",
  () => document.body.classList.add("pointer"),
  { passive: true },
);
document.addEventListener(
  "keydown",
  () => document.body.classList.remove("pointer"),
  true,
);
const motionEase="cubic-bezier(.2,.78,.22,1)";
function enterBlocks(nodes) {
  if(reduced())return;
  Array.from(nodes).slice(0,12).forEach((el,i)=>{
    el.animate([{opacity:0,translate:"0 9px"},{opacity:1,translate:"0 0"}],
      {duration:280,delay:Math.min(i,5)*24,easing:motionEase,fill:"backwards"});
  });
}
function animateIn(el){
  if(el===main){
    const sections=main.querySelectorAll(":scope > header,:scope > section:not(.market-section):not(:has(.catalog-toolbar)),.catalog-toolbar,.widget-grid > .watch-widget,.instrument-head,.instrument-grid > *");
    enterBlocks(sections);
  }else enterBlocks([el]);
}
const resultSelector=".market-item,button.deposit-row,.property-row[data-realty],a.account-row";
function resultKey(row){return row.dataset.asset || row.dataset.deposit || row.dataset.realty || row.getAttribute("href")}
function resultPositions(host){
  if(!host || reduced())return new Map();
  return new Map(Array.from(host.querySelectorAll(resultSelector),row=>[resultKey(row),row.getBoundingClientRect()]));
}
function animateResults(host,before){
  if(!host || reduced())return;
  const fresh=[];
  for(const row of host.querySelectorAll(resultSelector)){
    const old=before.get(resultKey(row));
    if(!old){fresh.push(row);continue}
    const next=row.getBoundingClientRect(),x=old.left-next.left,y=old.top-next.top;
    if(Math.abs(x)+Math.abs(y)>1 && next.top<innerHeight+40 && next.bottom>0){
      row.animate([{translate:`${x}px ${y}px`,opacity:.7},{translate:"0 0",opacity:1}],{duration:260,easing:motionEase});
    }
  }
  enterBlocks(fresh);
}
function pointsIn(points, period) {
  if (!points.length) return [];
  if (typeof period === "object") {
    return points.filter((p) => {
      const day = p.t.slice(0, 10);
      return day >= period.from && day <= period.to;
    });
  }
  const cutoff = Date.parse(points.at(-1).t) - period * 864e5;
  return points.filter((p) => Date.parse(p.t) >= cutoff);
}
const calendarIcon =
  '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="15" rx="4"/><path d="M7.5 3.5v4m9-4v4m-13 3.5h17"/></svg>';
function dateField(scope, name, label) {
  const id = scope + "-" + name;
  return `<div class="date-field"><span id="${id}-label">${label}</span><button type="button" data-date-field="${name}" aria-haspopup="dialog" aria-expanded="false" aria-controls="${scope}-calendar" aria-labelledby="${id}-label ${id}-value"><span id="${id}-value"></span>${calendarIcon}</button><input hidden type="date" name="${name}" required></div>`;
}
function setupCalendar(form) {
  const panel = form.querySelector(".date-menu");
  const triggers = [...form.querySelectorAll("[data-date-field]")];
  const iso = (date) => date.toISOString().slice(0, 10);
  const utc = (key) => new Date(key + "T12:00:00Z");
  const monthLabel = new Intl.DateTimeFormat("ru-RU", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  let field, cursor, motion;
  function reset() {
    for (const trigger of triggers) {
      trigger.setAttribute("aria-expanded", "false");
      const value = form.elements[trigger.dataset.dateField].value;
      trigger.firstElementChild.textContent = value
        ? decimalDate(value) + " " + value.slice(0, 4)
        : "Выбрать дату";
    }
  }
  const buttonFor = (input) =>
    form.querySelector(`[data-date-field="${input.name}"]`);
  function clamp(key) {
    return key < field.min ? field.min : key > field.max ? field.max : key;
  }
  function shiftedMonth(offset) {
    const date = utc(cursor),
      day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + offset);
    const end = new Date(date);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    date.setUTCDate(Math.min(day, end.getUTCDate()));
    return clamp(iso(date));
  }
  function paint() {
    const date = utc(cursor),
      month = cursor.slice(0, 7),
      first = utc(month + "-01"),
      end = new Date(first);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    const blanks = (first.getUTCDay() + 6) % 7;
    const current = form.elements[field.name === "from" ? "to" : "from"].value;
    const heading = monthLabel
      .formatToParts(date)
      .filter((p) => p.type === "month" || p.type === "year")
      .map((p) => p.value)
      .join(" ");
    if (!panel.querySelector(".date-month")) {
      const step = (offset, label) =>
        `<button data-action="text" type="button" data-month="${offset}" aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${offset < 0 ? "m14.5 5-7 7 7 7" : "m9.5 5 7 7-7 7"}"/></svg></button>`;
      panel.innerHTML = `<div class="date-month"><strong aria-live="polite"></strong><div>${step(-1, "Предыдущий месяц")}${step(1, "Следующий месяц")}<button data-action="text" type="button" data-calendar-dismiss aria-label="Закрыть календарь"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button></div></div><div class="date-week" aria-hidden="true">${["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((day) => "<span>" + day + "</span>").join("")}</div><div class="date-pages"><div class="date-days" role="group"></div></div>`;
    }
    for (const button of panel.querySelectorAll("[data-month]"))
      button.disabled = shiftedMonth(Number(button.dataset.month)).startsWith(
        month,
      );
    const title = panel.querySelector(".date-month strong");
    const grid = panel.querySelector(".date-days[role=group]");
    const previous = grid.dataset.calendarMonth;
    const turn = previous && month !== previous && panel.open && !reduced();
    let outgoing;
    if (turn) {
      panel.querySelector(".date-page-old")?.remove();
      const oldStyle = getComputedStyle(grid);
      outgoing = grid.cloneNode(true);
      outgoing.style.transform = oldStyle.transform;
      outgoing.style.opacity = oldStyle.opacity;
      outgoing.classList.add("date-page-old");
      outgoing.removeAttribute("role");
      outgoing.inert = true;
      outgoing.setAttribute("aria-hidden", "true");
      for (const day of outgoing.querySelectorAll("[data-day]"))
        day.removeAttribute("data-day");
      grid.before(outgoing);
    }
    let days = '<span aria-hidden="true"></span>'.repeat(blanks);
    for (let n = 1; n <= end.getUTCDate(); n++) {
      const key = month + "-" + String(n).padStart(2, "0");
      const inRange =
        key >= form.elements.from.value && key <= form.elements.to.value;
      days += `<button type="button" data-day="${key}" class="${inRange ? "within " : ""}${key === current ? "other-end" : ""}" aria-label="${decimalDate(key, true)}" aria-pressed="${key === field.value}" tabindex="${key === cursor ? 0 : -1}" ${key < field.min || key > field.max ? "disabled" : ""}>${n}</button>`;
    }
    grid.innerHTML = days;
    grid.dataset.calendarMonth = month;
    grid.setAttribute("aria-label", heading);
    if (title.textContent !== heading) title.textContent = heading;
    if (turn) {
      for (const el of [grid, title])
        el.getAnimations().forEach((a) => a.cancel());
      const shift = month > previous ? 20 : -20;
      const enter = [
        { opacity: 0, transform: `translateX(${shift}px)` },
        { opacity: 1, transform: "none" },
      ];
      const timing = { duration: 245, easing: "cubic-bezier(.2,.75,.25,1)" };
      grid.animate(enter, timing);
      title.animate(
        [{ opacity: 0.25, transform: `translateX(${shift / 3}px)` }, enter[1]],
        timing,
      );
      const leave = outgoing.animate(
        [
          {
            transform: outgoing.style.transform,
            opacity: outgoing.style.opacity,
          },
          { opacity: 0, transform: `translateX(${-shift}px)` },
        ],
        { duration: 145, easing: "ease-out", fill: "both" },
      );
      leave.onfinish = () => outgoing.remove();
    }
  }
  function focusDay() {
    panel
      .querySelector(`[data-day="${cursor}"]`)
      ?.focus({ preventScroll: true });
  }
  function position() {
    if (!field || !panel.open) return;
    const r = buttonFor(field).getBoundingClientRect(),
      gap = 8,
      edge = 12;
    const height = panel.offsetHeight,
      width = panel.offsetWidth,
      vw = document.documentElement.clientWidth,
      vh = window.innerHeight;
    const below = vh - r.bottom - gap - edge,
      above = r.top - gap - edge;
    const upward = below < height && above > below;
    const left = Math.max(edge, Math.min(r.left, vw - width - edge));
    const top = Math.max(
      edge,
      Math.min(
        upward ? r.top - gap - height : r.bottom + gap,
        vh - height - edge,
      ),
    );
    panel.style.left = left + "px";
    panel.style.top = top + "px";
    panel.style.transformOrigin =
      Math.max(12, Math.min(width - 12, r.left + r.width / 2 - left)) +
      "px " +
      (upward ? "100%" : "0%");
    panel.style.setProperty("--menu-lift", upward ? "10px" : "-10px");
  }
  function close(restore = false) {
    if (!panel.open || panel.classList.contains("closing")) return;
    const previous = field;
    panel.classList.add("closing");
    function finish() {
      if (panel.open) panel.close();
      panel.classList.remove("closing");
      reset();
      field = null;
      if (restore && previous && buttonFor(previous)?.isConnected)
        buttonFor(previous).focus({ preventScroll: true });
    }
    if (reduced()) {
      finish();
      return;
    }
    const live = getComputedStyle(panel);
    const start = { opacity: live.opacity, transform: live.transform };
    motion?.cancel();
    motion = panel.animate(
      [
        start,
        { opacity: 0, transform: "translateY(var(--menu-lift)) scale(.94)" },
      ],
      { duration: 180, easing: "cubic-bezier(.35,0,.65,1)", fill: "both" },
    );
    motion.onfinish = () => {
      motion.cancel();
      motion = null;
      finish();
    };
  }
  panel.oncancel = (e) => {
    e.preventDefault();
    close(true);
  };
  panel.onclose = () => window.removeEventListener("resize", position);
  for (const trigger of triggers) {
    trigger.onclick = () => {
      const input = form.elements[trigger.dataset.dateField];
      if (panel.open && input === field) {
        close(true);
        return;
      }
      reset();
      field = input;
      cursor = clamp(input.value || input.max);
      trigger.setAttribute("aria-expanded", "true");
      paint();
      panel.classList.remove("closing");
      panel.showModal();
      position();
      window.addEventListener("resize", position);
      if (!reduced()) {
        motion = panel.animate(
          [
            {
              opacity: 0,
              transform: "translateY(var(--menu-lift)) scale(.92)",
            },
            { opacity: 1, transform: "translateY(0) scale(1)" },
          ],
          { duration: 300, easing: "cubic-bezier(.16,.84,.25,1)" },
        );
      }
      focusDay();
    };
  }
  panel.onclick = (e) => {
    if (panel.classList.contains("closing")) return;
    if (e.target === panel) {
      const r = panel.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        close(true);
      return;
    }
    const button = e.target.closest("button");
    if (!button || button.disabled) return;
    if (button.hasAttribute("data-calendar-dismiss")) {
      close(true);
      return;
    }
    if (button.dataset.month) {
      cursor = shiftedMonth(Number(button.dataset.month));
      paint();
      position();
      const next = panel.querySelector(
        `[data-month="${button.dataset.month}"]`,
      );
      if (!next.disabled) next.focus({ preventScroll: true });
      else focusDay();
    } else if (button.dataset.day) {
      field.value = button.dataset.day;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      close(true);
    }
  };
  panel.onkeydown = (e) => {
    if (!e.target.matches("[data-day]")) return;
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[
      e.key
    ];
    const date = utc(cursor);
    if (delta) date.setUTCDate(date.getUTCDate() + delta);
    else if (e.key === "Home" || e.key === "End")
      date.setUTCDate(
        date.getUTCDate() +
          (e.key === "Home" ? 0 : 6) -
          ((date.getUTCDay() + 6) % 7),
      );
    else if (e.key === "PageUp" || e.key === "PageDown") {
      cursor = shiftedMonth(
        (e.key === "PageUp" ? -1 : 1) * (e.shiftKey ? 12 : 1),
      );
    } else return;
    if (!e.key.startsWith("Page")) cursor = clamp(iso(date));
    e.preventDefault();
    paint();
    position();
    focusDay();
  };
  reset();
  return { close, reset, buttonFor, panel };
}
function chartControls(host, h, period, scope, history, points) {
  let foot = host.querySelector(".chart-foot");
  if (!foot) {
    foot = document.createElement("div");
    foot.className = "chart-foot";
    foot.innerHTML = `<div class="range" role="group" aria-label="Период графика">${[
      [7, "Неделя"],
      [30, "Месяц"],
      [92, "3 месяца"],
    ]
      .map(
        ([days, label]) =>
          `<button data-range="${days}" data-scope="${scope}">${label}</button>`,
      )
      .join("")}</div>
      <button data-action="text" type="button" class="dates-toggle" aria-expanded="false" aria-controls="${scope}-dates"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="5.5" width="17" height="15" rx="4"/><path d="M7.5 3.5v4m9-4v4m-13 3.5h17"/></svg>Свой период</button>
      <div class="dates-reveal" id="${scope}-dates" inert><div class="dates-clip"><form class="dates-editor" novalidate>${dateField(scope, "from", "С даты")}${dateField(scope, "to", "По дату")}<button data-action="primary" type="submit">Применить</button><dialog class="date-menu" id="${scope}-calendar" aria-label="Календарь"></dialog><p class="dates-error" role="alert" hidden></p></form></div></div>`;
    host.append(foot);
  }
  const form = foot.querySelector("form"),
    toggle = foot.querySelector(".dates-toggle"),
    error = form.querySelector(".dates-error");
  const { from, to } = form.elements;
  const calendar = setupCalendar(form);
  const custom = typeof period === "object";
  foot
    .querySelectorAll("[data-range]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset.range) === period),
      ),
    );
  toggle.setAttribute("aria-pressed", String(custom));
  toggle.dataset.action = custom ? "secondary" : "text";
  toggle.disabled = history.length < 2;
  const reveal = foot.querySelector(".dates-reveal");
  function expand(open) {
    toggle.setAttribute("aria-expanded", String(open));
    reveal.inert = !open;
  }
  expand(false);
  toggle.onclick = () => {
    const open = reveal.inert;
    expand(open);
    if (!open) return;
    const first = history[0].t.slice(0, 10),
      last = history.at(-1).t.slice(0, 10);
    for (const input of [from, to]) {
      input.min = first;
      input.max = last;
      input.removeAttribute("aria-invalid");
    }
    from.value = custom ? period.from : points[0]?.t.slice(0, 10) || first;
    to.value = custom ? period.to : points.at(-1)?.t.slice(0, 10) || last;
    error.hidden = true;
    calendar.reset();
    calendar.buttonFor(from).focus({ preventScroll: true });
  };
  form.oninput = () => {
    error.hidden = true;
    for (const b of form.querySelectorAll("[data-date-field]"))
      b.removeAttribute("aria-invalid");
    from.removeAttribute("aria-invalid");
    to.removeAttribute("aria-invalid");
  };
  form.onkeydown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      if (calendar.panel.open) {
        calendar.close(true);
        return;
      }
      expand(false);
      toggle.focus({ preventScroll: true });
    }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const interval = { from: from.value, to: to.value };
    let issue = "",
      input = from;
    if (!from.value || !to.value) {
      issue = "Укажите обе даты";
      input = from.value ? to : from;
    } else if (!from.validity.valid || !to.validity.valid) {
      issue = `Доступна история с ${decimalDate(from.min, true)} по ${decimalDate(from.max, true)}`;
      input = from.validity.valid ? to : from;
    } else if (interval.from > interval.to) {
      issue = "Конечная дата должна быть позже начальной";
      input = to;
    } else if (pointsIn(history, interval).length < 2) {
      issue = "В этом интервале меньше двух наблюдений — расширьте период";
      input = to;
    }
    if (issue) {
      error.textContent = issue;
      error.hidden = false;
      input.setAttribute("aria-invalid", "true");
      calendar.buttonFor(input).setAttribute("aria-invalid", "true");
      calendar.buttonFor(input).focus({ preventScroll: true });
      return;
    }
    if (scope === "detail") state.detailPeriod = interval;
    else saveDashboardPeriod(scope, interval);
    drawChart(host, h, interval, scope);
    toggle.focus({ preventScroll: true });
  };
  while (host.firstChild !== foot) host.firstChild.remove();
  return foot;
}
function drawChart(host, h, days, scope) {
  if (!host) return;
  const detail = scope === "detail";
  if (detail) setDetailPrice();
  const inline=host.closest(".overview-item")?.querySelector(".overview-price");
  const readings=inline || host;
  const history = h?.points || [];
  const pts = pointsIn(history, days);
  const foot = chartControls(host, h, days, scope, history, pts);
  if (pts.length < 2) {
    if(inline){inline.querySelector(".readout").textContent="—";inline.querySelector(".chart-caption").textContent=""}
    foot.insertAdjacentHTML(
      "beforebegin",
      '<p class="empty">За этот период недостаточно наблюдений</p>',
    );
    syncSegments();
    return;
  }
  const prices = pts.map((p) => Number(p.c)),
    lo = Math.min(...prices),
    hi = Math.max(...prices);
  const digits = h.unit === "USD" && hi > 1000 ? 0 : hi < 1 ? 4 : 2,
    span = hi - lo || Math.max(1, hi * 0.015);
  const bottom = lo - span * 0.13,
    top = hi + span * 0.13;
  const start = Date.parse(pts[0].t),
    duration = Date.parse(pts.at(-1).t) - start || 1;
  const xy = pts.map((p) => [
    ((Date.parse(p.t) - start) / duration) * 1000,
    ((top - p.c) / (top - bottom)) * 100,
  ]);
  const line = xy.map(([x,y],i)=>{
    if(i && h.kind==="rate")return `H${x.toFixed(1)} V${y.toFixed(2)}`;
    return `${i?"L":"M"}${x.toFixed(1)} ${y.toFixed(2)}`;
  }).join(" ");
  const suffix = unitSymbol[h.unit] || (h.unit === "RUB/g" ? "₽/г" : h.unit === "RUB/oz" ? "₽/унц." : "₽");
  host.dataset.series = h.symbol || "";
  const fmtPrice = (p) => `${fmt(p, digits, digits)} ${suffix}`;
  const pctChange = (prices.at(-1) / prices[0] - 1) * 100;
  const liveText = inline ? (inline.dataset.livePrice ||= inline.querySelector(".readout").textContent) : null;
  if(inline){
    inline.querySelector(".readout").textContent=liveText || fmtPrice(prices.at(-1));
    inline.querySelector(".chart-caption").innerHTML=change(pctChange,"за период");
  }
  const markup = `${detail || inline ? "" : `<div class="chart-stats"><span class="readout">${fmtPrice(prices.at(-1))}</span><span class="small chart-caption">${change(pctChange, "за период")}</span></div>`}
 <div class="plot-wrap"><div class="plot-box" role="slider" tabindex="0" aria-label="Значение графика по дате" aria-valuemin="1" aria-valuemax="${pts.length}" aria-valuenow="${pts.length}" aria-valuetext="${decimalDate(pts.at(-1).t)}, ${fmtPrice(prices.at(-1))}"><svg aria-hidden="true" viewBox="0 0 1000 100" preserveAspectRatio="none"><defs><linearGradient class="chart-wash" id="${scope}-wash" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-opacity=".48"/><stop offset=".72" stop-opacity=".19"/><stop offset="1" stop-opacity=".045"/></linearGradient></defs><path class="gridline" d="M0 0H1000M0 50H1000M0 100H1000" fill="none"/><path d="${line} L1000 100 L0 100 Z" fill="url(#${scope}-wash)"/><path d="${line}" class="trace"/></svg><i class="hairline" hidden></i><i class="range-origin" hidden aria-hidden="true"></i><span class="plot-date" hidden aria-hidden="true"></span><i class="trace-dot" style="left:100%;top:${xy.at(-1)[1]}%" aria-hidden="true"></i></div>
 <div class="axis-y" aria-hidden="true"><span>${fmt(top, digits)}</span><span>${fmt((top + bottom) / 2, digits)}</span><span>${fmt(bottom, digits)}</span></div></div>
 <div class="axis-x"><span>${decimalDate(pts[0].t)}</span><span>${decimalDate(pts.at(-1).t)}</span></div>
 `;
  foot.insertAdjacentHTML("beforebegin", markup);
  syncSegments();
  const plot = $(".plot-box", host);
  let cursor = pts.length - 1;
  const show = (i, reading) => {
    cursor = Math.max(0, Math.min(pts.length - 1, i));
    const [x, y] = xy[cursor],
      p = pts[cursor];
    if (detail) setDetailPrice(reading ? p : null, h, fmtPrice(p.c));
    else {
      $(".readout", readings).textContent = reading || !liveText ? fmtPrice(p.c) : liveText;
      $(".chart-caption", readings).innerHTML = reading
        ? esc(decimalDate(p.t, true))
        : change(pctChange, "за период");
    }
    const dot = $(".trace-dot", plot),
      hair = $(".hairline", plot);
    dot.style.left = hair.style.left = `${x / 10}%`;
    dot.style.top = `${y}%`;
    hair.hidden = !reading;
    plot.toggleAttribute("data-reading",reading);
    const date=plot.querySelector(".plot-date");
    date.hidden=!reading;
    if(reading){
      date.textContent=decimalDate(p.t);
      date.style.setProperty("--point-x",x/10+"%");
      date.toggleAttribute("data-below",y<42);
    }
    plot.setAttribute("aria-valuenow", String(cursor + 1));
    plot.setAttribute(
      "aria-valuetext",
      `${decimalDate(p.t, true)}, ${fmtPrice(p.c)}`,
    );
  };
  const band=document.createElement("span");
  band.className="interval-band";
  band.hidden=true;
  plot.append(band);
  const reset=document.createElement("button");
  reset.type="button"; reset.className="interval-reset"; reset.dataset.action="text"; reset.textContent="Снять выделение"; reset.hidden=true;
  foot.before(reset);
  let startIndex=null, endIndex=null, pointer=null;
  function clearRange() {
    startIndex=endIndex=null; pointer=null;
    band.hidden=reset.hidden=true;
    plot.querySelector(".range-origin").hidden=true;
    show(pts.length-1,false);
  }
  function nearest(clientX) {
    const rect=plot.getBoundingClientRect();
    const x=(clientX-rect.left)*1000/rect.width;
    return xy.reduce((best,p,i)=>Math.abs(p[0]-x)<Math.abs(xy[best][0]-x)?i:best,0);
  }
  function selectTo(index) {
    show(index,true);
    endIndex=index;
    const a=Math.min(startIndex,index), b=Math.max(startIndex,index);
    band.hidden=reset.hidden=a===b;
    const origin=plot.querySelector(".range-origin");
    origin.hidden=a===b;
    origin.style.left=xy[startIndex][0]/10+"%";
    origin.style.top=xy[startIndex][1]+"%";
    if(a===b)return;
    Object.assign(band.style,{left:xy[a][0]/10+"%",width:(xy[b][0]-xy[a][0])/10+"%"});
    const delta=prices[b]-prices[a], sign=delta<0?"−":delta>0?"+":"";
    const amount=sign+fmtPrice(Math.abs(delta));
    const dates=decimalDate(pts[a].t,true)+" — "+decimalDate(pts[b].t,true);
    const pct=prices[a] ? change(delta/prices[a]*100) : "";
    $(detail?"#asset-value":".readout",detail?main:readings).textContent=amount;
    $(detail?"#asset-change":".chart-caption",detail?main:readings).innerHTML=pct+" · "+esc(dates);
    plot.setAttribute("aria-valuetext",dates+", изменение "+amount);
  }
  reset.onclick=()=>{clearRange();plot.focus()};
  plot.addEventListener("pointerdown",e=>{
    if(!e.isPrimary || e.button!==0)return;
    if(e.pointerType!=="mouse")plot.focus({preventScroll:true});
    pointer=e.pointerId;plot.setPointerCapture(pointer);
    startIndex=nearest(e.clientX);selectTo(startIndex);
  });
  plot.addEventListener("pointermove",e=>{
    if(e.pointerId===pointer)selectTo(nearest(e.clientX));
    else if(startIndex===null)show(nearest(e.clientX),true);
  });
  plot.addEventListener("pointerup",e=>{
    if(e.pointerId!==pointer)return;
    selectTo(nearest(e.clientX));pointer=null;
    if(startIndex===endIndex){
      if(e.pointerType==="mouse")clearRange();
      else {startIndex=endIndex=null;show(nearest(e.clientX),true)}
    }
  });
  plot.addEventListener("pointercancel",clearRange);
  plot.addEventListener("pointerleave",e=>{if(startIndex===null && e.pointerType==="mouse")show(pts.length-1,false)});
  plot.addEventListener("blur",()=>{if(startIndex===null)show(pts.length-1,false)});
  plot.addEventListener("keydown",e=>{
    if(e.key==="Escape")return clearRange();
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
    e.preventDefault();
    const next=Math.max(0,Math.min(pts.length-1,e.key==="Home"?0:e.key==="End"?pts.length-1:cursor+(e.key==="ArrowLeft"?-1:1)));
    if(e.shiftKey){startIndex??=cursor; selectTo(next)}
    else {clearRange();show(next,true)}
  });

}
const typeRoute = {
  fx: "fx",
  metal: "metals",
  stock: "stocks",
  bond: "stocks",
  crypto: "crypto",
};
const groupStamp = (t) => metadata.market.updated[typeRoute[t]];
function visibleText(value) {
  return String(value ?? "")
    .replace(/БН\.ру/gi, "БН")
    .replace(/(\d)\.(?=\d)/g, "$1,")
    .replace(/\bInc\./g, "Inc")
    .replace(/\bCorp\./g, "Corp")
    .replace(/\.\s+(?=[А-ЯЁA-Z])/g, ", ")
    .replace(/[.·]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const display = (value) => esc(visibleText(value));
function monthsText(n) {
  const forms = ["месяц", "месяца", "месяцев"],
    rules = new Intl.PluralRules("ru").select(n);
  return n + " " + forms[rules === "one" ? 0 : rules === "few" ? 1 : 2];
}
function termText(value) {
  if (!value) return "Уточнить";
  const text = String(value).toLowerCase();
  if (text.includes("бессрочно")) return "Без срока";
  if (text.startsWith("от") && text.includes("до")) {
    const bounds = text.match(/\d+/g);
    if (bounds?.length === 2) {
      const last = Number(bounds[1]) * (/\d\s*г/.test(text) ? 12 : 1);
      return bounds[0] + "–" + monthsText(last);
    }
  }
  if (text.startsWith("от")) {
    const start = text.match(/\d+/);
    if (start) return "От " + start[0] + " месяцев";
  }
  return visibleText(
    String(value)
      .replace(/(\d+)\s*мес\.?/gi, (_, n) => monthsText(Number(n)))
      .replace(
        /(\d+)\s*г\.?($|\s)/gi,
        (_, n, space) => n + " " + (Number(n) === 1 ? "год" : "года") + space,
      ),
  );
}
function brandSign(group, key, fallback, explicitUrl = "") {
  const path = explicitUrl || window.LISTING_MEDIA?.[group]?.[key];
  if (path) {
    return `<span class="company-mark"><img alt="" width="30" height="30" loading="lazy" referrerpolicy="no-referrer" src="${esc(path)}" onerror="this.replaceWith(document.createTextNode(${JSON.stringify(visibleText(fallback))}))"></span>`;
  }
  return `<span aria-hidden="true" class="company-mark ticker-mark">${display(fallback)}</span>`;
}
const metalImages = { XAU: "v2/metals/XAU.webp", XAG: "v2/metals/XAG.webp", XPT: "v2/metals/XPT.webp", XPD: "v2/metals/XPD.webp" };
function metalMark(code) {
  return metalImages[code] ? '<img class="ingot" src="'+metalImages[code]+'" width="54" height="48" alt="">' : '<span class="element-symbol">'+esc(code)+'</span>';
}
function catalogField(label,id,choices,value) {
  return `<label class="field">${esc(label)}<select id="${esc(id)}"><div class="picker-options">${options(choices,value)}</div></select></label>`;
}
function marketSort(t) {
  if (t === "bond") {
    return catalogField(
      "Сортировка",
      "market-sort",
      [
        ["", "По обороту"],
        ["yield", "Выше доходность"],
        ["coupon", "Выше купон"],
        ["mat", "Ближе погашение"],
        ["name", "По названию"],
      ],
      state.sort,
    );
  }
  const choices=[["","По умолчанию"],["up","Сначала рост"],["down","Сначала снижение"],["name","По названию"]];
  if(t==="crypto")choices.push(["cap","По капитализации"],["volume","По обороту"]);
  return catalogField("Сортировка","market-sort",choices,state.sort);
}
function displayTools(prefix,view,trend,chartLabel="Мини-график"){
  const make=(action,label,pressed,path)=>`<button type="button" data-display="${action}" aria-label="${label}" title="${label}" aria-pressed="${pressed}"><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg></button>`;
  return `<div class="display-tools" data-display-for="${prefix}" role="group" aria-label="Отображение"><div class="view-modes" role="group" aria-label="Вид каталога">${make("list","Список",view==="list",'<path d="M4 6h2m3 0h11M4 12h2m3 0h11M4 18h2m3 0h11"/>')}${make("grid","Карточки",view!=="list",'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>')}</div>${trend===null?"":make("trend",chartLabel,!!trend,'<path d="M3 4v16h18M6 15l4-5 4 2 6-7"/>')}</div>`;
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-display]");if(!b)return;
  const group=b.closest("[data-display-for]"), prefix=group.dataset.displayFor,action=b.dataset.display,trend=action==="trend";
  const on=b.getAttribute("aria-pressed")!=="true";
  if(trend)b.setAttribute("aria-pressed",String(on));
  else group.querySelectorAll("[data-display]:not([data-display=trend])").forEach(el=>el.setAttribute("aria-pressed",String(el===b)));
  if(!trend)syncSegments();
  if(prefix==="accounts"){
    accountView=action;
    try{localStorage.setItem("monetka.accounts.view",accountView)}catch{}
    accountRows();return;
  }
  if(prefix==="dep"){if(trend)state.depositTrend=on;else state.depositView=action;depositRows()}
  else if(prefix==="re"){if(trend)state.realtyTrend=on;else state.propertyView=action==="grid"?"cards":"list";realtyRows()}
  else {if(trend)state.sparks=on;else marketView=action;marketsRows()}
  try {
    localStorage.setItem("monetka.market.view",marketView);localStorage.setItem("monetka.market.sparks",state.sparks?"on":"off");
    localStorage.setItem("monetka.display",JSON.stringify([state.depositView,state.depositTrend,state.propertyView,state.realtyTrend]));
  }catch{}
});
try{
  const p=JSON.parse(localStorage.getItem("monetka.display"));
  if(Array.isArray(p)){state.depositView=p[0]==="grid"?"grid":"list";state.depositTrend=p[1]===true;state.propertyView=p[2]==="list"?"list":"cards";state.realtyTrend=p[3]===true}
}catch{}
function quoteSpark(type,x){
  const h=historyFor(type+":"+itemId(type,x),true);
  if(h)return sparkPlot(h.points.slice(-28).map(p=>p.c));
  if(Array.isArray(x.spark) && x.spark.length>=2)return sparkPlot(x.spark);
  return "";
}
function marketTabs(attribute,pairs,selected,label) {
  return `<div class="desk-tabs" role="group" aria-label="${esc(label)}">${pairs.map(([k,title])=>`<button type="button" ${attribute}="${esc(k)}" ${attribute==="data-crypto-unit"?'aria-label="'+(k==="USD"?"Доллары США":"Рубли")+'"':""} aria-pressed="${k===selected}">${display(title)}</button>`).join("")}</div>`;
}

function fxConverter() {
  const currencies=byType.fx.filter(x=>finite(x.value)&&x.value>0);
  if(!currencies.length)return "";
  const list=options(currencies.map(x=>[x.code,x.code]),state.fxCode);
  return `<aside class="desk-aside wallet-converter"><h2>Конвертер</h2>
  <div class="wallet-stack"><div class="wallet-entry"><label for="convert-value">Сумма</label><div class="wallet-sum"><input id="convert-value" type="number" step="any" min="0" value="${esc(state.fxAmount)}" inputmode="decimal"><span data-unit-slot="from"></span></div></div>
  <button data-action="secondary" id="convert-swap" type="button" aria-label="Поменять валюты местами" title="Поменять валюты местами">${svgIcon("fx")}</button>
  <div class="wallet-entry receipt"><label for="convert-result">Результат</label><div class="wallet-sum"><output id="convert-result" for="convert-value convert-code"></output><span data-unit-slot="to"></span></div></div></div>
  <span class="field wallet-currency"><select id="convert-code" aria-label="Иностранная валюта"><div class="picker-options">${list}</div></select></span><b id="fixed-rub">RUB</b></aside>`;
}
function updateConverter() {
  const input=$("#convert-value"),x=getAsset("fx",state.fxCode);
  if(!input||!x)return;
  const fromRub=state.fxFromRub, picker=$(".wallet-currency"),rub=$("#fixed-rub");
  const source=$("[data-unit-slot=from]"),target=$("[data-unit-slot=to]");
  const pickerSlot=fromRub?target:source, rubSlot=fromRub?source:target;
  if(picker.parentElement!==pickerSlot)pickerSlot.append(picker);
  if(rub.parentElement!==rubSlot)rubSlot.append(rub);
  state.fxAmount=input.value;
  const value=input.valueAsNumber;
  $("#convert-result").textContent=Number.isFinite(value)&&value>=0?fmt(fromRub?value/x.value:value*x.value,2):"—";
}
function sparkPlot(values,label) {
  const data=(values||[]).filter(finite).map(Number);
  if(data.length<2) return "";
  const lo=Math.min(...data), hi=Math.max(...data);
  const point=(v,i)=>`${(2+176*i/(data.length-1)).toFixed(1)},${(hi===lo?18:31-26*(v-lo)/(hi-lo)).toFixed(1)}`;
  return `<svg class="metal-spark" viewBox="0 0 180 36" preserveAspectRatio="none" role="img" aria-label="${esc(label || (data.length===2 ? 'Изменение цены за день' : 'Динамика цены по последним '+data.length+' наблюдениям'))}"><polyline points="${data.map(point).join(" ")}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

function metalTile(x) {
  const oz=state.metalUnit==="oz";
  const price=oz?x.ozRub:x.price;
  return `<button class="metal-card" data-metal="${esc(x.code)}" data-asset="metal:${esc(x.id)}">
    <span class="metal-identity">${metalMark(x.code)}<span><b>${display(getName("metal",x))}</b><small>${esc(x.code)}</small></span></span>
    ${quoteSpark("metal",x)}
    <strong class="metal-price">${finite(price)?money(price,2):"—"} <small>/ ${oz?"тр. унц.":"г"}</small></strong>
    <span class="metal-change">${change(x.change24h,"за день")}</span>
  </button>`;
}

function compactAmount(v,symbol) {
  if (!finite(v)) return "—";
  const n=Number(v);
  for(const [scale,label] of [[1e12,"трлн"],[1e9,"млрд"],[1e6,"млн"],[1e3,"тыс."]]) {
    if(n>=scale) return `${fmt(n/scale,2)} ${label} ${symbol}`;
  }
  return `${fmt(n,2)} ${symbol}`;
}

function coinTile(x) {
  const unit=state.cryptoUnit, rub=unit==="RUB", rate=rub?fxRateOn(metadata.market.updated.crypto):1;
  const cap=finite(rate)&&finite(x.marketCap)?rate*x.marketCap:null;
  const pct=dailyPercent("crypto",x);
  return `<button class="coin-tile" data-asset="crypto:${esc(x.id)}">
    <span class="coin-heading">${tokenFor("crypto",x)}<span><b>${display(getName("crypto",x))}</b>${getName("crypto",x)===x.symbol?"":`<small>${display(x.symbol)}</small>`}</span></span>
    <span class="coin-price">${getValue("crypto",x)}</span><span class="coin-change">${change(pct,"за день")}</span>
    ${finite(cap)?`<span class="coin-cap"><small>Капитализация</small><b>${compactAmount(cap,unitSymbol[unit])}</b></span>`:""}
  </button>`;
}

function exchangeTabs() {
  return marketTabs("data-exchange",[["","Все"],...Array.from(new Set(byType.stock.map(x=>x.market).filter(Boolean)),m=>[m,sourceName(m)])],state.exchange,"Биржа");
}

function catalogTableHead(t) {
  return `<div class="list-row head desk-table-head"><div class="table-order">${t==="stock"?exchangeTabs():"<strong>Курс к рублю</strong>"}${marketSort(t)}</div><span class="right">Цена</span><span class="right">За день</span></div>`;
}

let marketView = 'list';
try { if (localStorage.getItem('monetka.market.view') === 'grid') marketView = 'grid'; state.sparks=localStorage.getItem('monetka.market.sparks')!=='off'; } catch {}

function pageMarkets() {
  const isBonds = page === "stocks" && state.stocksTab !== "stocks";
  const type = isBonds ? "bond" : listType[page];
  const titles = {
    fx: "Курсы валют",
    crypto: "Котировки монет",
    stock: "Котировки акций",
    bond: state.stocksTab === "ofz" ? "ОФЗ (гособлигации)" : "Корпоративные облигации",
    metal: "Учётные цены",
  };
  const units=type==="stock"?catalogField("Биржа","quote-exchange",[["","Все биржи"],...Array.from(new Set(byType.stock.map(x=>x.market).filter(Boolean)),v=>[v,sourceName(v)])],state.exchange)
    :type==="crypto"?catalogField("Валюта цены","quote-unit",[["USD","Доллар США"],["RUB","Рубль"]],state.cryptoUnit)
    :type==="metal"?catalogField("Единица веса","quote-unit",[["gram","За грамм"],["oz","За унцию"]],state.metalUnit):"";
  return sectionBanner(page) + `<section class="market-section"><header class="catalog-toolbar"><h2>${titles[type]}</h2><div class="catalog-fields">${units}${marketSort(type)}</div>${resetControl()}${displayTools("quote",marketView,state.sparks)}</header>
    <div id="market-list"></div></section>` + (type === 'crypto' ? '<button data-action="secondary" class="quiet" data-crypto-info>О ценах</button>' : '');
}

function quoteItem(type, x) {
  const id = itemId(type, x);
  const code = x.symbol || x.code || x.ticker;
  const ounce = state.metalUnit === 'oz';
  const metalPrice = ounce ? x.ozRub : x.price;
  const price = type === 'metal' ? (finite(metalPrice) ? money(metalPrice,2) + (ounce ? ' / тр. унц.' : ' / г') : '—') : getValue(type,x);
  let note = type === 'stock' ? x.market : sourceName(x.source);
  if (type === 'bond') {
    const parts = [];
    if (finite(x.couponPct)) parts.push(`Купон ${fmt(x.couponPct, 2)}%`);
    if (x.matDate) parts.push(`до ${decimalDate(x.matDate, true)}`);
    note = parts.join(" · ") || "MOEX";
  } else if (type === 'crypto' && finite(x.marketCap)) {
    const rate = state.cryptoUnit === 'RUB' ? fxRateOn(metadata.market.updated.crypto) : 1;
    if (finite(rate)) note = 'Капитализация ' + compactAmount(rate * x.marketCap,unitSymbol[state.cryptoUnit]);
  }
  const movementHtml = type === 'bond' && finite(x.yieldPct)
    ? `<span class="pos">${fmt(x.yieldPct, 2)}% годовых</span>`
    : change(dailyPercent(type,x),'за день');
  const spark=state.sparks?quoteSpark(type,x):"";
  return `<button class="market-item" data-asset="${esc(type+':'+id)}" ${type==='metal'?'data-metal="'+esc(x.code)+'"':''}>
    <span class="asset-id">${tokenFor(type,x)}<span><b data-link-label>${display(getName(type,x))}</b><small>${display(code)}</small></span></span>
    <strong>${price}</strong><span class="movement">${movementHtml}</span>
    <small class="quote-note">${display(note || '')}</small>${spark?`<span class="quote-spark">${spark}</span>`:""}</button>`;
}

function marketTableRow(t,x) {
  const stock=t==="stock", pct=x.change24h, key=x.symbol||x.code||x.ticker;
  return `<button class="list-row desk-quote-row" data-asset="${esc(t+":"+itemId(t,x))}"><span class="asset-id">${tokenFor(t,x)}<span><span class="name">${display(getName(t,x))}</span><small class="asset-meta"><span>${display(key)}</span><span>${display(stock?x.market:sourceName(x.source))}</span></small></span></span><span class="val">${getValue(t,x)}</span><span class="delta"><span class="${stock ? (pct>0?"daily-up":pct<0?"daily-down":"daily-flat") : ""}">${change(pct)}</span></span></button>`;
}

function marketsRows() {
  syncReset();
  const prior=resultPositions($("#market-list"));
  const isBonds = page === "stocks" && state.stocksTab !== "stocks";
  const t = isBonds ? "bond" : listType[page];
  const rows = isBonds
    ? byType.bond.filter((x) => x.bondType === state.stocksTab)
    : t==="stock" && state.exchange ? byType[t].filter(x=>x.market===state.exchange) : [...byType[t]];
  if(state.sort==="name")rows.sort((a,b)=>getName(t,a).localeCompare(getName(t,b),"ru"));
  if(state.sort==="volume")rows.sort((a,b)=>(b.volume||0)-(a.volume||0));
  if(state.sort==="cap")rows.sort((a,b)=>(b.marketCap||0)-(a.marketCap||0));
  if(state.sort==="yield")rows.sort((a,b)=>(b.yieldPct??-1)-(a.yieldPct??-1));
  if(state.sort==="coupon")rows.sort((a,b)=>(b.couponPct??-1)-(a.couponPct??-1));
  if(state.sort==="mat")rows.sort((a,b)=>String(a.matDate||"9999").localeCompare(String(b.matDate||"9999")));
  if(["up","down"].includes(state.sort)){
    const movement=new Map(rows.map(x=>[x,dailyPercent(t,x)]));
    rows.sort((a,b)=>{
      const n=movement.get(a),m=movement.get(b);
      if(!finite(n)||!finite(m))return Number(finite(m))-Number(finite(n));
      return (m-n)*(state.sort==="up"?1:-1);
    });
  }
  const visible=rows.slice(0,state.limit);
  const content = `<div class="market-results" data-view="${marketView}" data-sparks="${state.sparks}">${visible.map(x => quoteItem(t,x)).join("")}</div>`;
  const figuresEl = $(".cover-figures");
  if(t==="stock" && figuresEl)figuresEl.innerHTML=figureList("stocks");
  $("#market-list").innerHTML=rows.length?content+more(rows.length):empty(isBonds ? "Облигаций пока нет" : "Котировок пока нет");
  animateResults($("#market-list"),prior);
  if (state.sparks && (t === "fx" || t === "metal")) {
    const missing = visible.filter((x) => {
      const k = t + ":" + itemId(t, x);
      return !historyFor(k, true) && !(Array.isArray(x.spark) && x.spark.length >= 2);
    });
    if (missing.length) {
      const targetPage = page;
      Promise.all(
        missing.map((x) => ensureHistory(t + ":" + itemId(t, x)))
      ).then((loaded) => {
        if (page === targetPage && loaded.some(Boolean)) {
          marketsRows();
        }
      });
    }
  }
}

function depositPage() {
  const banks=[["","Все банки"],...Array.from(new Set(deposits.items.map(d=>d.bank))).sort((a,b)=>a.localeCompare(b,"ru")).map(n=>[n,n])];
  const fields=`<label class="field">Сумма, ₽<input id="dep-amount" type="number" min="1" max="1000000000000" step="any" inputmode="decimal" value="${esc(state.amount)}"></label>
    <label class="field">Срок, мес.<input id="dep-term" type="number" min="1" max="120" step="1" inputmode="numeric" placeholder="Любой" value="${esc(state.term?state.months:"")}"></label>
    ${catalogField("Банк","dep-bank",banks,state.bank)}`;
  const sort=catalogField("Сортировка","dep-sort",[["rate","Выше ставка"],["bank","По банку"]],state.depositSort);
  return bankCatalogPage("deposits","Вклады банков",fields,"match-count",sort,displayTools("dep",state.depositView,state.depositTrend,"Рост вклада"),'<div id="deposits-list"></div>');
}
function bankCatalogPage(section,title,fields,counter,sort,tools,results){
  return `<section class="bank-catalog" aria-label="${title}">
    <header class="market-cover cover-${section} bank-banner"><div class="bank-intro"><h1>${title}</h1>
      <div class="catalog-toolbar bank-filters"><div class="catalog-fields">${fields}</div></div></div>
      <div class="cover-art" aria-hidden="true"><img alt="" decoding="async" src="${sectionMedia[section]}"></div></header>
    <div class="filter-heading bank-results-heading"><h2><output id="${counter}" aria-live="polite"></output></h2><div class="bank-result-controls">${sort}${resetControl()}${tools}</div></div>
    ${results}</section>`;
}
function changedFilters() {
  if(page==="accounts")return accountFilters.type!==accountDefaults.type || accountFilters.sort!==accountDefaults.sort;
  if(page==="deposits"){
    const amount=$("#dep-amount"),term=$("#dep-term");
    return (amount?amount.value!== "500000":state.amount!==500000) || (term?term.value!=="" || term.validity.badInput:state.term) || state.bank || state.depositSort!=="rate";
  }
  if(page==="realty")return state.city || state.rooms || state.reSource || state.seller || state.sort;
  return state.sort || (page==="stocks" && state.exchange) || (page==="crypto" && state.cryptoUnit!=="USD") || (page==="metals" && state.metalUnit!=="gram");
}
function resetControl(){
  return `<button data-action="text" class="quiet reset-filters" data-filter-reset ${changedFilters()?"":"hidden"}>Сбросить фильтры</button>`;
}
function syncReset(){
  const button=main.querySelector("[data-filter-reset]");
  if(button)button.hidden=!changedFilters();
}
function resetCatalog(){
  if(page==="accounts"){
    Object.assign(accountFilters,accountDefaults);
    main.innerHTML=accountsPage();accountRows();syncSegments();
    main.querySelector("[data-account-kind][aria-pressed=true]")?.focus({preventScroll:true});
    return;
  }
  state.limit=30;state.sort="";
  if(page==="realty")Object.assign(state,{city:"",rooms:"",reSource:"",seller:""});
  else if(page==="deposits")Object.assign(state,{amount:500000,months:12,term:false,bank:"",depositSort:"rate"});
  else {
    if(page==="stocks")state.exchange="";
    if(page==="metals")state.metalUnit="gram";
    if(page==="crypto")state.cryptoUnit="USD";
    try {if(page==="crypto")localStorage.setItem("monetka.crypto.unit","USD")}catch{}
  }
  const section=main.querySelector(".catalog-toolbar")?.closest("section");
  if(!section)return;
  const template=document.createElement("template");
  template.innerHTML=page==="realty"?realtyPage():page==="deposits"?depositPage():pageMarkets();
  section.replaceWith(template.content.querySelector(".catalog-toolbar").closest("section"));
  syncSegments();
  if(page==="realty")realtyRows();else if(page==="deposits")depositRows();else {marketsRows();if(page==="crypto")$(".cover-figures").innerHTML=figureList("crypto")}
  main.querySelector(".catalog-toolbar :is(input,select:not([hidden]),.select-fallback)")?.focus({preventScroll:true});
}
let cardCatalog = [];
const accountDefaults={type:"debit",sort:"payout",limit:20};
const accountFilters={...accountDefaults};
let accountView="list";
try {if(localStorage.getItem("monetka.accounts.view")==="grid")accountView="grid"}catch{}
const cardPalette={
  "Т-Банк":["#292a2c","#0a0c10"],"Альфа-Банк":["#ff4835","#b20d1d"],"Сбер":["#3abd98","#0b7255"],"Сбербанк":["#3abd98","#0b7255"],"ВТБ":["#1768dc","#062865"],"Газпромбанк":["#4668f4","#101e55"],"Россельхозбанк":["#4b9e35","#195132"],"Совкомбанк":["#e75e37","#a72526"],"Яндекс Банк":["#9555eb","#431172"],"МТС Банк":["#ef3040","#971a32"],"ПСБ":["#ea652e","#30447d"],"Озон Банк":["#3374fc","#2522b5"],"Уралсиб":["#5386ce","#243d90"],"ОТП Банк":["#77ab34","#275435"],"Ак Барс":["#19ae90","#076e68"],"МКБ":["#d71d3c","#7b1e3f"]
};
let businessAccounts = [];
const cardPayouts = {};
function accountSortOptions(type){
  const common=[["payout","Выше выплата"],["fee","Дешевле обслуживание"]];
  if(type==="debit")common.push(["reward","Выше кешбэк"]);
  if(type==="credit")common.push(["grace","Дольше без процентов"]);
  return common;
}
function accountsPage(){
  const {type,sort}=accountFilters;
  const types=[["debit","Дебетовые"],["credit","Кредитные"],["business","Для бизнеса"]];
  const tabs=`<div class="account-kinds" role="group" aria-label="Категория предложения">${types.map(([key,label])=>`<button type="button" data-account-kind="${key}" aria-pressed="${key===type}">${label}</button>`).join("")}</div>`;
  return bankCatalogPage("accounts","Карты и счета",tabs,"account-total",catalogField("Сортировка","acc-sort",accountSortOptions(type),sort),displayTools("accounts",accountView,null),'<div id="accounts-list"></div>');
}
function payoutFor(product){
  return product.payout ?? cardPayouts[accountKey(product)];
}
function productSortValue(product,sort){
  if(sort==="payout")return payoutFor(product);
  if(sort==="fee" && product.type==="business")return product.monthlyFee;
  const raw=product[sort]||"";
  const match=raw.replace(/[\s\u00a0\u202f]/g,"").match(/\d+(?:[,.]\d+)?/);
  if(!match)return null;
  let amount=Number(match[0].replace(",","."));
  if(sort==="fee" && /в год/i.test(raw))amount/=12;
  if(sort==="fee" && /в день/i.test(raw))amount*=365/12;
  if(sort==="grace" && /мес/i.test(raw))amount*=30;
  return amount;
}
function accountProductImage(card){
  return card.type==="business"?`<div class="business-mark" aria-hidden="true">${brandSign("bank",card.bank,card.bank[0],card.logo||"")}</div>`:cardFace(card);
}
const CARD_FRONT_ART = {
  "debit-tbank-black": "v2/cards/debit-tbank-black.png",
};
function cardFace(c){
  const [a,b]=cardPalette[c.bank] || (c.tint ? [c.tint, c.tint] : ["#466d76","#183540"]);
  const bankLogo = window.LISTING_MEDIA?.bank?.[c.bank] || c.logo || "";
  const frontArt = CARD_FRONT_ART[c.id] || (c.bank==="Т-Банк" && c.name==="Black" ? "v2/cards/debit-tbank-black.png" : "");
  const artUrl = c.image || frontArt || "";
  const isFront = Boolean(frontArt && !c.image) || (c.bank==="Т-Банк" && c.name==="Black");
  const imgAttrs = isFront ? 'data-front-face' : 'crossorigin="anonymous"';
  return `<div class="card-stage" aria-hidden="true"><div class="bank-plastic" data-issuer="${esc(c.bank)}" data-product="${esc(c.name)}" style="--card-a:${a};--card-b:${b}"><div class="card-engraving"></div><span class="card-issuer">${esc(c.bank)}</span>${bankLogo?`<span class="plastic-mark" style="background-image:url(${esc(bankLogo)})"></span>`:""}<i class="card-chip"></i><b class="card-product">${esc(c.name)}</b>${artUrl?`<img loading="lazy" decoding="async" ${imgAttrs} referrerpolicy="no-referrer" src="${esc(artUrl)}" alt="">`:""}</div></div>`;
}
function accountKey(c){return String(c.id || c.key || "")}
function accountLink(c){return "#/accounts/"+encodeURIComponent(accountKey(c))}
function cardMetric(label,value){
  return value?`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`:"";
}
function accountDetail(id){
  const card=businessAccounts.find(c=>accountKey(c)===id)||cardCatalog.find(c=>accountKey(c)===id);
  if(!card)return missingDetail("accounts");
  const business=card.type==="business",credit=card.type==="credit";
  const goHref = card.id ? `/api/go?id=${encodeURIComponent(card.id)}` : safeUrl(card.url);
  const action = goHref ? `<a class="detail-action" data-action="primary" target="_blank" rel="noreferrer" href="${esc(goHref)}">Оформить ↗</a>` : "";
  const termFacts = Array.isArray(card.terms) && card.terms.length
    ? card.terms.map(t => cardMetric(t.label, t.value)).join("")
    : cardMetric("Обслуживание",card.fee)+(business?"":credit?cardMetric("Кредитный лимит",card.limit)+cardMetric("Льготный период",card.grace)+cardMetric("Ставка годовых",card.apr):cardMetric("Кешбэк",card.reward));
  const payout=payoutFor(card);
  const perksHtml = Array.isArray(card.perks) && card.perks.length
    ? `<section class="card-extra"><h2>Преимущества</h2><ol>${card.perks.map(p => `<li><span>${esc(p)}</span></li>`).join("")}</ol></section>`
    : "";
  const note = textsData.items?.cards?.note || cardsMeta.note;
  main.innerHTML=`<article class="card-profile"><a class="back-to-cards" href="#/accounts" data-return-account-kind="${card.type}">‹ Карты и счета</a>
    <header class="card-profile-head"><div><p>${esc(card.bank)} · ${business?"Расчётный счёт":credit?"Кредитная карта":"Дебетовая карта"}</p><h1>${esc(card.name)}</h1>${action}</div>${accountProductImage(card)}</header>
    <section class="card-profile-terms"><h2>${business?"Условия счёта":"Условия карты"}</h2><dl>${card.benefit?cardMetric("Выгода",card.benefit):""}${termFacts}${payout!=null?cardMetric("Выплата за оформление",money(payout)):""}</dl></section>${perksHtml}
    <footer><dl class="card-sources">
      ${note?`<div><dt>Примечание</dt><dd>${esc(note)}</dd></div>`:""}
      ${cardsMeta.updated?`<div><dt>Дата данных</dt><dd><time>${esc(decimalDate(cardsMeta.updated, true))}</time></dd></div>`:""}
    </dl></footer></article>`;
}
function accountRows(){
  const {type,limit,sort}=accountFilters;
  const business=type==="business",credit=type==="credit";
  const matches=(business?businessAccounts:cardCatalog).filter(c=>c.type===type);
  matches.sort((a,b)=>{
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const left=productSortValue(a,sort),right=productSortValue(b,sort);
    if(left==null || right==null)return Number(left==null)-Number(right==null);
    return sort==="fee"?left-right:right-left;
  });
  $("#account-total").textContent=business?counted(matches.length,"счёт","счёта","счетов"):counted(matches.length,"карта","карты","карт");
  syncReset();
  const list=$("#accounts-list"),prior=resultPositions(list);
  const metrics=[["payout","За оформление"],["fee","Обслуживание"]];
  if(!business)metrics.push(credit?["grace","Льготный период"]:["reward","Кешбэк"]);
  const rows=matches.slice(0,limit).map(c=>`<a class="list-row account-row" href="${accountLink(c)}">
    <div class="account-identity">${accountProductImage(c)}<span><b data-link-label>${esc(c.name)}</b><small>${esc(c.bank)}</small></span></div>
    ${metrics.map(([key,label])=>{
      const payout=payoutFor(c);
      const value=key==="payout"?(payout!=null?money(payout):"—"):(c[key]||"—");
      return `<span class="account-value"><small>${label}</small>${esc(value)}</span>`;
    }).join("")}</a>`).join("");
  list.innerHTML=rows?`<div class="catalog bank-results account-results" data-view="${accountView}" data-type="${type}">
    <div class="list-row account-row head" aria-hidden="true"><span>${business?"Счёт":"Карта"}</span>${metrics.map(([,label])=>`<span>${label}</span>`).join("")}</div>${rows}</div>`:empty("Предложений пока нет");
  if(matches.length>limit)list.insertAdjacentHTML("beforeend",`<button data-action="secondary" class="quiet center load-next" data-account-more>Показать ещё ${Math.min(20,matches.length-limit)} <span aria-hidden="true">＋</span></button>`);
  animateResults(list,prior);
}
document.addEventListener("click",e=>{
  if(e.target.closest("[data-account-more]")){accountFilters.limit+=20;accountRows()}
});
document.addEventListener("click",e=>{
  const back=e.target.closest("[data-return-account-kind]");
  if(back && accountFilters.type!==back.dataset.returnAccountKind){Object.assign(accountFilters,accountDefaults,{type:back.dataset.returnAccountKind})}
  const button=e.target.closest("[data-account-kind]");
  if(!button || button.dataset.accountKind===accountFilters.type)return;
  accountFilters.type=button.dataset.accountKind;
  accountFilters.limit=20;
  if(!accountSortOptions(accountFilters.type).some(([key])=>key===accountFilters.sort))accountFilters.sort=accountDefaults.sort;
  for(const tab of button.parentElement.querySelectorAll("[data-account-kind]"))tab.setAttribute("aria-pressed",String(tab===button));
  main.querySelector("#acc-sort").closest(".field").outerHTML=catalogField("Сортировка","acc-sort",accountSortOptions(accountFilters.type),accountFilters.sort);
  accountRows();syncSegments();
});
document.addEventListener("change",e=>{
  if(e.target.id==="acc-sort"){accountFilters.sort=e.target.value;accountFilters.limit=20;accountRows()}
});
main.addEventListener("error",e=>{if(e.target.matches(".bank-plastic img"))e.target.remove()},{capture:true});
// Only display isolated landscape fronts. Other source images can include scenery or portrait mockups.
function showCardFront(img){
  const face=img.parentElement;
  if(img.dataset.frontFace==="cover"){
    img.style.objectFit="cover";
    face.classList.add("has-art");
    return;
  }
  if(img.hasAttribute("data-front-face")){
    if(Math.abs(img.naturalWidth/img.naturalHeight-1.586)<.12)face.classList.add("has-art");
    return;
  }
  const w=128,h=Math.round(w*img.naturalHeight/img.naturalWidth);
  if(h<38 || h>200)return img.remove();
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(img,0,0,w,h);
  let pixels;
  try{pixels=ctx.getImageData(0,0,w,h).data}catch{return img.remove()}
  const alpha=(x,y)=>pixels[(y*w+x)*4+3];
  let x1=w,y1=h,x2=-1,y2=-1,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(alpha(x,y)>215){
    x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);count++;
  }
  const bw=x2-x1+1,bh=y2-y1+1;
  if(!count || Math.abs(bw/bh-1.586)>.075 || count/(bw*bh)<.96 ||
    [[x1,y1],[x1,y2],[x2,y1],[x2,y2]].some(([x,y])=>alpha(x,y)>96))return img.remove();
  Object.assign(img.style,{width:(100*w/bw)+"%",height:(100*h/bh)+"%",left:(-100*x1/bw)+"%",top:(-100*y1/bh)+"%",objectFit:"fill"});
  face.classList.add("has-art");
}
main.addEventListener("load",e=>{if(e.target.matches(".bank-plastic img"))showCardFront(e.target)},{capture:true});
main.addEventListener("pointermove",e=>{
  const stage=e.target.closest(".card-stage");
  if(!stage || e.pointerType==="touch" || reduced())return;
  const r=stage.getBoundingClientRect(),x=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y=Math.min(1,Math.max(0,(e.clientY-r.top)/r.height));
  const grid=stage.closest(".account-results")?.dataset.view==="grid";
  stage.style.setProperty("--tilt-x",((.5-y)*(grid?32:20))+"deg");stage.style.setProperty("--tilt-y",((x-.5)*(grid?40:26))+"deg");stage.style.setProperty("--shine",(x*100)+"%");
});
main.addEventListener("pointerout",e=>{const stage=e.target.closest(".card-stage");if(stage&&!stage.contains(e.relatedTarget)){stage.style.removeProperty("--tilt-x");stage.style.removeProperty("--tilt-y");stage.style.removeProperty("--shine")}});
function realtyPage() {
  return sectionBanner('realty') + '<section aria-labelledby="property-count">' + realtyFilterFields() + '<div id="realty-list" data-view="cards"><div class="property-list"></div></div></section>';
}
const tokenFor = (t, x) => {
  if (t === "metal") return metalMark(x.code);
  if (t === "stock") return brandSign("stock", x.ticker, x.ticker, x.logo || "");
  if (t === "bond") {
    const label = x.bondType === "ofz" ? "ОФЗ" : "ОБЛ";
    return `<span class="token bond-token" data-bond-type="${esc(x.bondType || "corp")}" aria-hidden="true">${label}</span>`;
  }
  if (t === "crypto") {
    const sym = String(x.symbol || "").toLowerCase();
    return brandSign("crypto", x.id, x.symbol, sym ? `/logos/crypto/${encodeURIComponent(sym)}.png` : "");
  }
  const symbols = {
    USD: "$",
    EUR: "€",
    CNY: "¥",
    GBP: "£",
    CHF: "Fr",
    JPY: "¥",
    TRY: "₺",
    KZT: "₸",
    BYN: "Br",
    AED: "دإ",
  };
  return `<span class="token currency-token" data-code="${esc(x.code)}" aria-hidden="true">${display(symbols[x.code] || x.code)}</span>`;
};
function heading(title, note = "") {
  return `<div class="page-top"><div><h1>${esc(title)}</h1>${note ? `<p>${esc(note)}</p>` : ""}</div></div>`;
}

function options(pairs, current) {
  return pairs
    .map(
      ([v, s]) =>
        `<option value="${esc(v)}"${v === current ? " selected" : ""}>${display(s)}</option>`,
    )
    .join("");
}

function empty(s) {
  return `<div class="empty" role="status">${s}</div>`;
}
function more(n) {
  return n > state.limit
    ? `<button data-action="secondary" class="quiet center load-next" data-more>Показать ещё ${Math.min(30,n-state.limit)} <span aria-hidden="true">＋</span></button>`
    : "";
}
function fitsTerm(d, months) {
  const text = (d.termText || "").toLowerCase().replaceAll("ё", "е");
  if (text.includes("бессрочно")) return true;
  if (text.includes(","))
    return (text.match(/\d+/g) || []).map(Number).includes(months);
  const bounds = [...text.matchAll(/(\d+)\s*(мес|г\.?)?/g)].map(
    (m) => Number(m[1]) * (m[2]?.startsWith("г") ? 12 : 1),
  );
  if (bounds.length > 1) return months >= bounds[0] && months <= bounds[1];
  if (bounds.length === 1)
    return text.includes("от") ? months >= bounds[0] : months === bounds[0];
  return d.termDays ? months === Math.round(d.termDays / 30) : false;
}
function depMatches() {
  return deposits.items
    .filter(
      (d) =>
        (!d.currency || d.currency === "RUB") &&
        (!state.bank || state.bank===d.bank) && (!state.term || fitsTerm(d, state.months)) &&
        (!finite(d.min) || d.min <= state.amount) &&
        (!finite(d.max) || d.max >= state.amount),
    )
    .sort((a, b) => state.depositSort==="bank"?a.bank.localeCompare(b.bank,"ru")||b.rate-a.rate:b.rate-a.rate);
}

function depositGrowth(d) {
  if(!state.depositTrend || !finite(d.rate))return "";
  const months=Array.from({length:120},(_,i)=>i+1).filter(n=>fitsTerm(d,n));
  const term=months.includes(state.months)?state.months:months[0];
  if(!term)return "";
  const gain=state.amount*d.rate/100*term/12;
  const samples=Array.from({length:term+1},(_,n)=>state.amount+gain*n/term);
  return `<span class="deposit-trend"><small>Доход за ${monthsText(term)}</small><b>${money(gain)}</b>${sparkPlot(samples,"Расчётная сумма вклада по месяцам")}</span>`;
}
function depositRows() {
  syncReset();
  const prior=resultPositions($("#deposits-list"));
  const amountInput = $("#dep-amount"), termInput = $("#dep-term");
  const counter=$("#match-count");counter.textContent="";
  if (!amountInput.value || !amountInput.validity.valid || !termInput.validity.valid) {
    $("#deposits-list").innerHTML = empty("Введите сумму вклада и срок от 1 до 120 месяцев.");
    return;
  }
  const rows = depMatches();counter.textContent=counted(rows.length,"предложение","предложения","предложений");
  $("#deposits-list").innerHTML =
    `<div class="catalog deposit-results bank-results" data-view="${state.depositView}"><div class="list-row deposit-row head"><span>Вклад</span><span class="right">Годовых</span><span class="right"><span class="term-column-title">Срок</span><span class="term-mobile-title">Ставка и срок</span></span></div>${rows.map((d) => `<button class="list-row deposit-row" data-deposit="${esc(d.id)}"><span class="asset-id bank-label">${brandSign("bank", d.bank, d.bank[0])}<span><span class="name" data-link-label>${display(d.bank)}</span><small>${display(d.name)}</small></span></span><span class="val">${fmt(d.rate)}%</span><span class="right small">${esc(termText(d.termText))}</span>${depositGrowth(d)}</button>`).join("") || empty("Нет предложений с такими условиями")}</div>`;
  animateResults($("#deposits-list"),prior);
}
function filterCount() {
  return [state.city, state.rooms, state.reSource, state.seller, state.sort].filter(Boolean)
    .length;
}

function realtyFilterFields() {
  const choices = (key) =>
    [...new Set(realty.items.map((x) => String(x[key] || "")).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "ru", { numeric: true }))
      .map((v) => [v, v]);
  const field = (name, id, items, value) =>
    `<label class="field">${name}<select id="${id}"><div class="picker-options">${options(items, value)}</div></select></label>`;
  return `<header class="housing-filters catalog-toolbar"><h2 id="property-count" aria-live="polite"></h2><div class="catalog-fields">${field("Город", "re-city", [["", "Все города"], ...choices("city")], state.city)}${field("Комнаты", "re-rooms", [["", "Любое количество"], ...choices("rooms")], state.rooms)}${field("Площадка", "re-source", [["", "Все площадки"], ...choices("source")], state.reSource)}${field("Продавец", "re-seller", [["", "Все"], ["owner", "От собственника"], ["agency", "Агентство"]], state.seller)}${field(
      "Сортировка",
      "re-sort",
      [
        ["", "Как в источнике"],
        ["owner", "Сначала от собственника"],
        ["less", "Сначала дешевле"],
        ["more", "Сначала дороже"],
      ],
      state.sort,
    )}</div>${resetControl()}${displayTools("re",state.propertyView,state.realtyTrend,"История цены квартиры")}</header>`;
}
function cleanTitle(s) {
  return (s || "Квартира").replace(/м\s*2\b/g, "м²");
}
function propertyName(x) {
  if (!finite(x.area)) return cleanTitle(x.title);
  const rooms = String(x.rooms || "");
  const kind = /^[1-9]\d?$/.test(rooms)
    ? `${rooms}-комнатная квартира`
    : /студи/i.test(rooms)
      ? "Студия"
      : cleanTitle(x.title).replace(/\s+\d+[,.]?\d*\s*м².*$/, "");
  return `${visibleText(kind).replace(/[,;\s]+$/, "")}, ${fmt(x.area)} м²`;
}
function propertyAddress(x) {
  const address = visibleText(x.address);
  return x.city && address.toLowerCase().startsWith(x.city.toLowerCase() + ",")
    ? address
    : [x.city, address].filter(Boolean).join(", ");
}
const preferredPlatforms=["Авито","Циан","Яндекс"];
function platformPriority(source){
  const index=preferredPlatforms.indexOf(source);
  return index<0?preferredPlatforms.length:index;
}
function publicationKey(x){
  if(x.propertyId)return "property:"+x.propertyId;
  // Keep different flats in the same building distinct. Merge only with a shared photo and matching particulars.
  if(x.img && x.address && /\d/.test(x.address) && x.city && finite(x.area) && x.rooms){
    const normal=v=>String(v).toLocaleLowerCase("ru").replace(/[.,]/g," ").replace(/\s+/g," ").trim();
    return JSON.stringify([normal(x.city),normal(x.address),String(x.rooms),Number(x.area),x.img.split("?")[0]]);
  }
  return "listing:"+x.id;
}
const publications=new Map();
function rebuildPublications(){
  publications.clear();
  for(const row of realty.items){
    const key=publicationKey(row);
    if(!publications.has(key))publications.set(key,[]);
    publications.get(key).push(row);
  }
  for(const group of publications.values())group.sort((a,b)=>platformPriority(a.source)-platformPriority(b.source));
}
rebuildPublications();
function platformLinks(x){
  const group=publications.get(publicationKey(x)) || [x];
  const links=group.flatMap(row=>[{source:row.source,url:row.url},...(Array.isArray(row.publications)?row.publications:[])]);
  return links.filter((item,i,list)=>item.source && safeUrl(item.url) && list.findIndex(other=>other.url===item.url)===i).sort((a,b)=>platformPriority(a.source)-platformPriority(b.source));
}
function platformButton(x){
  const links=platformLinks(x);
  return `<button type="button" class="platform-choice" data-platforms="${esc(x.id)}" aria-label="Выбрать площадку для ${display(propertyName(x))}">${providerBadge(links[0]?.source || x.source)}${links.length>1?`<span>+${links.length-1}</span>`:""}</button>`;
}
function platformMenu(x) {
  const links=platformLinks(x);
  const domains={"Авито":"avito.ru","Циан":"cian.ru","Яндекс":"realty.yandex.ru"};
  const alternatives=preferredPlatforms.filter(source=>!links.some(item=>item.source===source));
  const address=propertyAddress(x);
  return `<div class="platform-menu"><h3>Публикации</h3>${links.map(item=>`<a class="platform-link" target="_blank" rel="noreferrer" href="${safeUrl(item.url)}">${providerBadge(item.source)}<span data-link-label>Открыть объявление ↗</span></a>`).join("") || "<p>Ссылка не указана</p>"}${address && alternatives.length?`<h3>Поиск по адресу</h3><p>${display(address)}</p><div class="platform-search">${alternatives.map(source=>`<a target="_blank" rel="noreferrer" href="https://yandex.ru/search/?text=${encodeURIComponent("site:"+domains[source]+" "+address+" "+fmt(x.area)+" м²")}">${display(source)} ↗</a>`).join("")}</div>`:""}</div>`;
}
function providerBadge(source) {
  const logo = window.LISTING_MEDIA?.providers[source];
  return `<span class="provider-badge">${logo ? `<img src="${esc(logo)}" width="19" height="19" alt="">` : ""}<span>${display(source)}</span></span>`;
}
function propertyPhoto(x) {
  const path = safeUrl(x.img);
  if (path)
    return `<img class="property-photo" src="${path}" width="240" height="170" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" onerror="const s=document.createElement('span');s.className='property-photo photo-empty';s.textContent='Фото не указано';this.replaceWith(s)">`;
  return `<span class="property-photo photo-empty">Фото не указано</span>`;
}
const listingObserver =
  typeof IntersectionObserver === "function"
    ? new IntersectionObserver(
        (entries) => {
          let sequence = 0;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const row = entry.target;
            listingObserver.unobserve(row);
            row.style.setProperty(
              "--listing-delay",
              Math.min(sequence++, 3) * 28 + "ms",
            );
            row.classList.remove("listing-wait");
          }
        },
        { threshold: 0.025 },
      )
    : null;
function prepareListing(row) {
  const photo = row.querySelector("img.property-photo");
  if (photo && !photo.complete) {
    photo.classList.add("photo-pending");
    const ready = () => photo.classList.remove("photo-pending");
    photo.addEventListener("load", ready, { once: true });
    photo.addEventListener("error", ready, { once: true });
  }
  if (listingObserver && !reduced()) {
    row.classList.add("listing-wait");
    listingObserver.observe(row);
  }
}
function propertyPriceChart(x){
  const current=Number(x.price),previous=Number(x.pricePrev);
  if(!Number.isFinite(current)||current<=0)return '<small class="property-history">Цена не указана</small>';
  if(!Number.isFinite(previous)||previous<=0){
    return `<span class="property-history history-single"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M10 6v4l2.5 1.5"/></svg>В истории пока одна цена</span>`;
  }
  const delta=current-previous;
  const firstY=delta>0?32:delta<0?8:20,lastY=40-firstY;
  const label="Ранее "+money(previous)+", сейчас "+money(current);
  return `<span class="property-history"><span class="history-heading"><b>Цена квартиры</b><span>${change(delta/previous*100)}</span></span>
    <svg viewBox="0 0 240 40" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><path d="M5 ${firstY} L235 ${lastY}" stroke="currentColor" vector-effect="non-scaling-stroke" fill="none" stroke-width="2"/><svg x="231" y="${lastY-4}" width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="currentColor"/></svg><svg x="1" y="${firstY-4}" width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="currentColor"/></svg></svg>
    <span class="history-values"><span><small>Ранее</small>${money(previous)}</span><span><small>Сейчас</small>${money(current)}</span></span></span>`;
}
function realtyRows() {
  syncReset();
  const prior=resultPositions($("#realty-list"));
  document.querySelectorAll("[data-room-pick]").forEach(b=>b.setAttribute("aria-pressed",String(state.rooms===b.dataset.roomPick)));
  const rows = Array.from(publications.values(),group=>state.reSource ? group.find(x=>x.source===state.reSource) || (platformLinks(group[0]).some(link=>link.source===state.reSource)?group[0]:null) : group[0]).filter(Boolean).filter(
    (x) =>
      (!state.city || x.city === state.city) &&
      (!state.rooms || String(x.rooms) === state.rooms) &&
      (!state.seller || x.sellerType === state.seller),
  );
  if (state.sort === "owner") {
    rows.sort((a, b) => {
      const ao = a.sellerType === "owner" ? 0 : 1;
      const bo = b.sellerType === "owner" ? 0 : 1;
      return ao - bo || (a.price || 0) - (b.price || 0);
    });
  } else if (state.sort) {
    rows.sort((a, b) => (a.price - b.price) * (state.sort === "less" ? 1 : -1));
  }
  $("#property-count").textContent = counted(rows.length,"объявление","объявления","объявлений");
  const host = $("#realty-list");
  host.dataset.view=state.propertyView;
  const list = host.querySelector(".property-list");
  const current = new Map(
    [...list.querySelectorAll("[data-realty]")].map((row) => [
      row.dataset.realty,
      row,
    ]),
  );
  const visible = rows.slice(0, state.limit);
  list.querySelector(".empty")?.remove();
  const template = document.createElement("template");
  visible.forEach((x, index) => {
    let row = current.get(String(x.id));
    if (!row) {
      const ownerBadge = x.sellerType === "owner" ? '<span class="owner-pill">Собственник</span>' : "";
      template.innerHTML = `<article class="property-row list-row" data-realty="${esc(x.id)}">${propertyPhoto(x)}<a class="prop-title property-open" href="#/realty/${encodeURIComponent(x.id)}">${esc(propertyName(x))}${ownerBadge}</a><span class="prop-address">${display(propertyAddress(x))}</span>${platformButton(x)}<strong class="prop-price">${money(x.price)}</strong></article>`;
      row = template.content.firstElementChild;
      prepareListing(row);
    }
    const comparison=row.querySelector(".property-history");
    if(state.realtyTrend && !comparison)row.insertAdjacentHTML("beforeend",propertyPriceChart(x));
    if(!state.realtyTrend)comparison?.remove();
    if (list.children[index] !== row)
      list.insertBefore(row, list.children[index] || null);
    current.delete(String(x.id));
  });
  for (const row of current.values()) {
    listingObserver?.unobserve(row);
    row.remove();
  }
  if (!rows.length)
    list.innerHTML = empty("По выбранным условиям объявлений нет");
  const next = host.querySelector("[data-more]");
  if (next && rows.length > state.limit)
    next.textContent = `Показать ещё (${rows.length - state.limit})`;
  else {
    next?.remove();
    host.insertAdjacentHTML("beforeend", more(rows.length));
  }
  animateResults(host,prior);
}
function showPanel(title, html) {
  const wasOpen = dialog.open;
  dialog.querySelector(".sheet-actions")?.remove();
  if (!wasOpen) trigger = document.activeElement;
  bodyPanel.scrollTop = 0;
  $("#panel-title").textContent = visibleText(title);
  bodyPanel.innerHTML = html;
  if (!wasOpen) {
    dialog.showModal();
    animateIn(dialog);
  }
}
function dockPanelActions(selector) {
  const actions = bodyPanel.querySelector(selector);
  actions.classList.add("sheet-actions");
  dialog.querySelector(".sheet").append(actions);
}
function line(label, value) {
  return `<div class="line"><span class="muted">${esc(label)}</span><b>${display(value)}</b></div>`;
}
function srcLink(href, label, action) {
  const url = safeUrl(href);
  return url
    ? `<a ${action ? `class="detail-action" data-action="${action}"` : 'class="text-link"'} target="_blank" rel="noreferrer" href="${url}">${esc(label)}</a>`
    : "";
}
function quoteSource(t, x) {
  if (t === "fx") return sourceName(x.source);
  if (t === "stock" || t === "bond") return sourceName(x.market || "MOEX");
  if (t === "metal") return "ЦБ РФ";
  return (
    (market.crypto.meta?.stale ? "CoinPaprika" : market.crypto.provider) +
    (state.cryptoUnit !== "USD" ? " и ЦБ РФ" : "")
  );
}
function setDetailPrice(point, h, formatted) {
  const separator=state.asset.indexOf(":"),t=state.asset.slice(0,separator),id=state.asset.slice(separator+1),
    x = getAsset(t, id);
  $("#asset-value").textContent = point ? formatted : t==="metal" && page==="metals" && state.metalUnit==="oz" ? money(x.ozRub,2)+"/унц." : getValue(t,x);
  $("#asset-change").innerHTML = point
    ? t === "crypto"
      ? `Закрытие ${decimalDate(point.t)}`
      : "Цена закрытия"
    : change(dailyPercent(t, x), "за день");
  $("#asset-date").textContent = decimalDate(point?.t || groupStamp(t), true);
  $("#asset-source").textContent = sourceName(
    point ? h.source : quoteSource(t, x),
  );
}
function detailFrame(section,title,identity,follow,content) {
  return `<article class="instrument-page"><nav class="detail-crumb"><a href="${link(section)}">← ${display(nav[section])}</a></nav><header class="instrument-head"><div><div class="instrument-identity">${identity}</div><h1>${display(title)}</h1></div>${follow}</header><div class="instrument-grid">${content}</div></article>`;
}
function missingDetail(section) {
  main.innerHTML=`${heading("Объект не найден")}<a data-action="primary" class="quiet" href="${link(section)}">К списку</a>`;
}
function detailFact(label,value) {
  return `<div><dt>${display(label)}</dt><dd>${display(value)}</dd></div>`;
}
function assetDetail(key) {
  const sep=key.indexOf(":"),t=key.slice(0,sep),id=key.slice(sep+1),x=getAsset(t,id);
  if(!x)return missingDetail(typeRoute[t]);
  state.asset=key;state.detailPeriod=30;
  const h=historyFor(key,true), symbol=x.ticker||x.symbol||x.code;
  const facts=[];
  if(h?.source && h.source!==quoteSource(t,x))facts.push(detailFact("Источник графика",h.source));
  if(t==="stock"){
    if(x.market)facts.push(detailFact("Биржа",sourceName(x.market)));
    if(finite(x.lot))facts.push(detailFact("Размер лота",fmt(x.lot)+" шт."));
  }
  if(t==="bond"){
    facts.push(detailFact("Тип", x.bondType === "ofz" ? "ОФЗ (государственная облигация)" : "Корпоративная облигация"));
    if(finite(x.yieldPct))facts.push(detailFact("Доходность к погашению", fmt(x.yieldPct, 2) + "% годовых"));
    if(finite(x.couponPct))facts.push(detailFact("Ставка купона", fmt(x.couponPct, 2) + "% годовых"));
    if(finite(x.couponValue))facts.push(detailFact("Размер купона", money(x.couponValue, 2)));
    if(x.nextCoupon)facts.push(detailFact("Следующий купон", decimalDate(x.nextCoupon, true)));
    if(finite(x.couponPeriod))facts.push(detailFact("Периодичность купона", fmt(x.couponPeriod, 0) + " дн."));
    if(finite(x.aci))facts.push(detailFact("НКД", money(x.aci, 2)));
    if(finite(x.faceValue))facts.push(detailFact("Номинал", money(x.faceValue, 0)));
    if(finite(x.pricePct))facts.push(detailFact("Цена от номинала", fmt(x.pricePct, 2) + "%"));
    if(x.matDate)facts.push(detailFact("Дата погашения", decimalDate(x.matDate, true)));
  }
  if(t==="crypto"){
    if(finite(x.marketCap))facts.push(detailFact("Капитализация",compactAmount(x.marketCap,"$")));
    if(finite(x.volume))facts.push(detailFact("Оборот за сутки",compactAmount(x.volume,"$")));
  }
  if(t==="metal")facts.push(detailFact("Единица веса",state.metalUnit==="oz"?"Тройская унция":"Грамм"));
  if(t==="fx" && finite(x.prev))facts.push(detailFact("Предыдущий курс",fmt(x.prev,4)+" ₽"));
  const exchangeLink=t==="crypto" ? srcLink(x.tradeUrl,"Открыть на бирже","primary") : "";
  const links=exchangeLink || (x.buyLinks||[]).map(l=>srcLink(l.url,l.label,"secondary")).join("");
  const chart='<div id="detail-chart"></div>';
  const identity=tokenFor(t,x)+(symbol?`<span>${display(symbol)}</span>`:"");
  main.innerHTML=detailFrame(typeRoute[t],getName(t,x),identity,followControl(typeRoute[t],id,!exchangeLink),
    `<section class="instrument-panel price-panel"><h2>Динамика цены</h2><div class="detail-quote"><strong class="readout" id="asset-value"></strong><span id="asset-change"></span></div>${chart}</section>
    <aside class="instrument-panel"><h2>О котировке</h2><dl class="instrument-facts">${facts.join("")}<div><dt>Источник</dt><dd id="asset-source"></dd></div><div><dt>Дата данных</dt><dd><time id="asset-date"></time></dd></div></dl>${links?`<div class="instrument-links">${links}</div>`:""}</aside>`);
  setDetailPrice();
  const host = $("#detail-chart");
  if (h) {
    drawChart(host, h, state.detailPeriod, "detail");
  } else if (host) {
    host.innerHTML = '<p class="empty">Загружаем историю…</p>';
    Promise.all([
      ensureHistory(key),
      t === "crypto" && state.cryptoUnit !== "USD" ? ensureHistory("fx:USD") : Promise.resolve(),
    ]).then(() => {
      if (state.asset !== key || !host.isConnected) return;
      const loaded = historyFor(key, true);
      if (loaded) drawChart(host, loaded, state.detailPeriod, "detail");
      else host.innerHTML = '<p class="empty">История пока недоступна</p>';
    });
  }
}
const metroRegions=[
  {
    "cities": [
      "Санкт-Петербург",
      "Юкки",
      "Ольгино"
    ],
    "lines": [
      [
        "1 · Кировско-Выборгская",
        "#d63338",
        "Академическая|Гражданский проспект|Площадь Мужества|Лесная|Площадь Ленина|Пушкинская|Технологический институт|Нарвская|Ленинский проспект|Проспект Ветеранов|Чернышевская"
      ],
      [
        "2 · Московско-Петроградская",
        "#0075bd",
        "Парнас|Проспект Просвещения|Озерки|Петроградская|Сенная площадь|Технологический институт|Электросила|Звёздная|Черная речка|Купчино"
      ],
      [
        "3 · Невско-Василеостровская",
        "#15924b",
        "Беговая|Гостиный двор|Василеостровская|Приморская|Елизаровская|Рыбацкое"
      ],
      [
        "4 · Лахтинско-Правобережная",
        "#e77819",
        "Ладожская|Проспект Большевиков|Улица Дыбенко"
      ],
      [
        "5 · Фрунзенско-Приморская",
        "#864292",
        "Комендантский проспект|Крестовский остров|Старая Деревня|Чкаловская|Садовая|Звенигородская|Обводный канал|Проспект Славы|Шушары"
      ]
    ]
  },
  {
    "cities": [
      "Москва",
      "Балашиха",
      "Путилково",
      "Бутово",
      "Химки"
    ],
    "lines": [
      [
        "1 · Сокольническая",
        "#d93039",
        "Бульвар Рокоссовского"
      ],
      [
        "3 · Арбатско-Покровская",
        "#0876ba",
        "Митино"
      ],
      [
        "4 · Филёвская",
        "#41aad8",
        "Фили"
      ],
      [
        "7 · Таганско-Краснопресненская",
        "#8d489c",
        "Планерная|Кузьминки"
      ],
      [
        "16 · Троицкая",
        "#20745c",
        "Университет Дружбы Народов"
      ],
      [
        "МЦД-2 · Курско-Рижский",
        "#ce467d",
        "Бутово"
      ],
      [
        "МЦД-3 · Ленинградско-Казанский",
        "#dc6838",
        "Молжаниново|Левобережная"
      ],
      [
        "МЦД-4 · Калужско-Нижегородский",
        "#37a75f",
        "Ольгино|Поклонная"
      ]
    ]
  },
  {
    "cities": [
      "Екатеринбург",
      "Арамиль",
      "Исток",
      "Большой Исток",
      "Шабровский",
      "посёлок Совхозный"
    ],
    "lines": [
      [
        "Линия 1",
        "#168958",
        "Ботаническая|Чкаловская|Геологическая"
      ]
    ]
  },
  {
    "cities": [
      "Казань",
      "Усады",
      "деревня Куюки",
      "Сокуры",
      "СНТ Татарстан",
      "Осиново"
    ],
    "lines": [
      [
        "1 · Центральная",
        "#168958",
        "Дубравная|Проспект Победы|Площадь Тукая|Козья слобода"
      ]
    ]
  },
  {
    "cities": [
      "Новосибирск",
      "Каменка"
    ],
    "lines": [
      [
        "2 · Дзержинская",
        "#208950",
        "Золотая Нива|Берёзовая Роща"
      ]
    ]
  }
];
function metroCaption(x){
  if(!x.metro)return "";
  const normal=s=>s.toLocaleLowerCase("ru").replace(/ё/g,"е");
  const area=metroRegions.find(region=>region.cities.includes(x.city));
  const lines=area?.lines.filter(([, ,stations])=>stations.split("|").some(station=>normal(station)===normal(x.metro)))||[];
  const description=lines.map(([label,color])=>{
    const [number,name]=label.split(" · ");
    return name
      ? `<small><span class="metro-number" style="--line-color:${color}">${esc(number)}</span>${esc(name)}</small>`
      : `<small class="metro-line-name" style="--line-color:${color}">${esc(label)}</small>`;
  }).join("");
  return `<span class="metro-station"><b>${esc(x.metro)}</b>${description}</span>`;
}
const listingMapTiles = [];
const listingMaps = {};
const mapCredit='<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a>, <a href="https://openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a>, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';
// WGS84 reference points for the settlements in this catalogue, from GeoNames (CC BY 4.0).
const listingCityCenters={"Санкт-Петербург":[59.93863,30.31413],"Москва":[55.75204,37.61781],"Челябинск":[55.1611,61.42877],"Уфа":[54.74306,55.96779],"Шабровский":[56.63597,60.58065],"Российский":[45.11519,39.03733],"Исток":[56.777,60.8825],"Ростов-на-Дону":[47.21997,39.70769],"Сокуры":[55.61847,49.39946],"Бутово":[55.54355,37.58786],"Балашиха":[55.79479,37.94794],"Химки":[55.9001,37.42848],"Путилково":[55.86273,37.38832],"Екатеринбург":[56.85733,60.61529],"деревня Куюки":[55.71718,49.35502],"Большой Исток":[56.7195,60.7833],"Пушкино":[55.09462,73.47143],"Арамиль":[56.6977,60.8369],"Усады":[55.68147,49.22073],"Юкки":[60.11024,30.28503],"Осиново":[55.8809,48.881],"посёлок Совхозный":[56.76374,60.54938],"Казань":[55.78874,49.12214],"Краснообск":[54.9198,82.9909]};
function centerJourney(x,point){
  const kazanDistrict=x.city==="СНТ Татарстан" && (x.address||"").includes("городской округ Казань");
  const center=listingCityCenters[kazanDistrict?"Казань":x.city];
  if(!point?.exact || !center)return "";
  const rad=Math.PI/180;
  const a=Math.sin((center[0]-point.lat)*rad/2)**2
    + Math.cos(point.lat*rad)*Math.cos(center[0]*rad)*Math.sin((center[1]-point.lon)*rad/2)**2;
  const km=12742*Math.asin(Math.sqrt(Math.min(1,a)));
  const walk=km<1.5;
  // Walking allows for the street layout. Transit uses the catalogue estimate including access time.
  const minutes=walk?Math.max(1,Math.round(km*1.25/4.5*60)):Math.max(5,Math.round((8+km/18*60)/5)*5);
  const distance=km<0.1?"менее 0,1 км":fmt(km,1)+" км";
  const trip=new URLSearchParams({rtext:point.lat+","+point.lon+"~"+center.join(","),rtt:walk?"pd":"mt"});
  return `<section class="center-journey" aria-label="Путь до центра"><header><h3>${kazanDistrict?"До центра Казани":"До центра"}</h3>${srcLink("https://yandex.ru/maps/?"+trip,"Маршрут до центра ↗")}</header>
    <dl><div><dt>По прямой</dt><dd>${distance}</dd></div><div><dt>${walk?"Пешком":"Общественным транспортом"}</dt><dd>≈ ${minutes} мин</dd></div></dl>
    <small>Время ориентировочное. Центр по данным <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">GeoNames</a>.</small>
  </section>`;
}
function propertyLocation(x,address,query,map){
  const area=listingMaps[x.id];
  const params=new URLSearchParams({lang:"ru_RU",l:"map"});
  if(area){
    const center=`${area.lon},${area.lat}`;
    params.set("ll",center);
    params.set("z",area.exact?"16":"12");
    if(area.exact)params.set("pt",center+",pm2gnm");
  }else{
    params.set("text",query);
  }
  const routeEnd=area?.exact?`${area.lat},${area.lon}`:query;
  const route="https://yandex.ru/maps/?rtext=~"+encodeURIComponent(routeEnd)+"&rtt=mt";
  const widget="https://yandex.ru/map-widget/v1/?"+params.toString();
  const preview=area?`<div class="location-preview"><img src="${listingMapTiles[area.tile]}" alt="${display("Карта района, "+address)}" width="540" height="270">${area.exact?'<span class="location-pin" aria-hidden="true"></span>':""}<small class="map-attribution">${mapCredit}</small></div>`:"";
  return `<section class="listing-location" aria-labelledby="location-heading"><header><h2 id="location-heading" tabindex="-1">Расположение</h2>${srcLink(route,"Маршрут ↗")}</header>
    <p>${display(address)}${area&&!area.exact?" <small>Примерное расположение</small>":""}</p>
    <div class="location-map" id="listing-map" data-map-id="${esc(x.id)}" data-widget="${esc(widget)}" data-map-title="${display(address)}">${preview}</div>
    <div class="location-links">${srcLink(map,"Открыть в Яндекс Картах ↗")}${area?'<button type="button" class="location-switch" aria-controls="listing-map" data-map-switch>Сохранённая схема</button>':""}</div>
  </section>`;
}
let savedListingMap=null;
function closeSavedMap(){
  if(!savedListingMap)return;
  const container=savedListingMap.getContainer();
  savedListingMap.remove();
  savedListingMap=null;
  container.remove();
}
function showSavedMap(host){
  const area=listingMaps[host.dataset.mapId];
  const preview=host.querySelector(".location-preview");
  if(!area||!preview||!window.L)return;
  const layer=document.createElement("div");
  layer.className="listing-live-map";
  layer.setAttribute("aria-label","Сохранённая карта района, "+host.dataset.mapTitle);
  preview.append(layer);
  const map=L.map(layer,{zoomControl:false,scrollWheelZoom:false,zoomSnap:.25,maxBoundsViscosity:1,maxZoom:19});
  savedListingMap=map;
  const center=L.latLng(area.lat,area.lon),pixel=map.project(center,15);
  const bounds=L.latLngBounds(map.unproject(pixel.subtract([310,155]),15),map.unproject(pixel.add([310,155]),15));
  map.setMaxBounds(bounds);
  function fitSavedArea(){
    const minimum=Math.min(map.getMaxZoom(),map.getBoundsZoom(bounds,true));
    const previous=map.getZoom();
    const atMinimum=previous==null || previous<=map.getMinZoom();
    const target=atMinimum?center:map.getCenter();
    map.setMinZoom(minimum).setView(target,atMinimum?minimum:Math.max(minimum,previous),{animate:false});
    map.panInsideBounds(bounds,{animate:false});
  }
  fitSavedArea();
  map.on("resize",fitSavedArea);
  L.imageOverlay(listingMapTiles[area.tile],bounds,{attribution:mapCredit}).addTo(map);
  if(area.exact)L.marker(center,{icon:L.divIcon({className:"listing-marker",html:'<span class="location-pin"></span>',iconSize:[24,24],iconAnchor:[12,24]}),title:host.dataset.mapTitle,alt:host.dataset.mapTitle}).addTo(map);
  map.attributionControl.setPrefix(false);
  L.control.zoom({position:"topright",zoomInTitle:"Приблизить",zoomOutTitle:"Отдалить"}).addTo(map);
}
function setListingMap(host,live){
  closeSavedMap();
  const preview=host.querySelector(".location-preview");
  const frame=host.querySelector("iframe");
  if(preview)preview.hidden=live;
  if(live&&!frame){
    const widget=document.createElement("iframe");
    widget.title="Яндекс Карты, "+host.dataset.mapTitle;
    widget.loading="lazy";
    widget.referrerPolicy="strict-origin-when-cross-origin";
    widget.allowFullscreen=true;
    widget.src=host.dataset.widget;
    host.append(widget);
  }else if(!live&&frame){
    frame.remove();
  }
  if(!live)showSavedMap(host);
  const toggle=host.parentElement.querySelector("[data-map-switch]");
  if(toggle)toggle.textContent=live?"Сохранённая схема":"Интерактивная карта";
}
main.addEventListener("click",event=>{
  if(event.target.closest("[data-map-switch]")){
    const host=main.querySelector(".location-map");
    setListingMap(host,!host.querySelector("iframe"));
  }
});
window.addEventListener("offline",()=>{
  const host=main.querySelector(".location-map:has(.location-preview)");
  if(host)setListingMap(host,false);
});
const listingGalleryPhotos = {};
function mountListingGallery(x){
  const gallery=main.querySelector(".property-gallery");
  const stage=gallery.querySelector(".gallery-stage");
  const controls=gallery.querySelector(".gallery-controls");
  const saved=window.LISTING_MEDIA?.photos?.[x.id];
  const known=listingGalleryPhotos[x.id];
  const sourcePhotos=Array.isArray(x.images)?x.images.filter(url=>typeof url==="string" && safeUrl(url)):[];
  const photos=known?.length
    ? known.map(item=>item.catalog && !item.preview?{...item,preview:saved}:item)
    : Array.from(new Set([x.img,...sourcePhotos])).map(url=>({url,preview:url===x.img?saved:null}));
  const slides=photos.filter(item=>item.preview || (navigator.onLine && safeUrl(item.url)));
  if(!slides.length && saved)slides.push({preview:saved});
  let index=0,request=0;
  function showPhoto(next){
    const ticket=++request;
    index=next;
    const slide=slides[index];
    const label=slides.length>1?"Фото "+(index+1)+" из "+slides.length:"Фото из объявления";
    if(slides.length>1)controls.querySelector(".gallery-index").textContent=(index+1)+" из "+slides.length;
    const placeholder=text=>{
      const note=document.createElement("span");
      note.className="gallery-message";
      note.textContent=text;
      stage.replaceChildren(note);
      stage.removeAttribute("aria-busy");
    };
    if(!slide){placeholder("Фотография не указана");return}
    stage.setAttribute("aria-busy","true");
    const picture=new Image();
    picture.alt=label;
    picture.className="detail-photo";
    picture.referrerPolicy="no-referrer";
    picture.decoding="async";
    picture.onload=()=>{
      if(ticket!==request||!gallery.isConnected)return;
      picture.style.setProperty("--photo-ratio",picture.naturalWidth/picture.naturalHeight);
      stage.replaceChildren(picture);
      stage.removeAttribute("aria-busy");
    };
    const source=(slide.full || !navigator.onLine || !slide.url)?slide.preview:slide.url;
    picture.onerror=()=>{
      if(ticket!==request||!gallery.isConnected)return;
      if(slide.preview && picture.src!==slide.preview){picture.src=slide.preview;return}
      placeholder("Фото недоступно");
    };
    picture.src=source;
  }
  showPhoto(0);
  let controlsBound = false;
  function enableGalleryControls() {
    if (slides.length < 2) return;
    controls.hidden = false;
    controls.querySelector(".gallery-index").textContent = (index + 1) + " из " + slides.length;
    if (controlsBound) return;
    controlsBound = true;
    gallery.tabIndex = 0;
    gallery.setAttribute("aria-roledescription", "галерея");
    const move = step => showPhoto((index + step + slides.length) % slides.length);
    controls.querySelector(".gallery-prev").onclick = () => move(-1);
    controls.querySelector(".gallery-next").onclick = () => move(1);
    gallery.addEventListener("keydown", event => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const steps = { ArrowLeft: -1, ArrowRight: 1 };
      if (!(event.key in steps)) return;
      event.preventDefault();
      move(steps[event.key]);
    });
    let start = null;
    stage.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      start = { id: event.pointerId, x: event.clientX, y: event.clientY };
      stage.setPointerCapture(event.pointerId);
    });
    stage.addEventListener("pointercancel", () => { start = null; });
    stage.addEventListener("pointerup", event => {
      if (start?.id !== event.pointerId) return;
      const dx = event.clientX - start.x, dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.3) move(dx < 0 ? 1 : -1);
    });
  }
  enableGalleryControls();
  if (!listingGalleryPhotos[x.id]) {
    fetch(`/api/realty-photos?id=${encodeURIComponent(x.id)}`, { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        const urls = (data?.images || []).filter(u => typeof u === "string" && safeUrl(u));
        if (!urls.length) return;
        listingGalleryPhotos[x.id] = urls.map(url => ({ url, preview: null }));
        if (!gallery.isConnected) return;
        const existing = new Set(slides.map(s => s.url).filter(Boolean));
        let added = false;
        for (const url of urls) {
          if (!existing.has(url)) {
            slides.push({ url, preview: null });
            existing.add(url);
            added = true;
          }
        }
        if (added) enableGalleryControls();
      })
      .catch(() => {});
  }
}
function realtyDetail(id){
  const x=realty.items.find(x=>String(x.id)===id);
  if(!x)return missingDetail("realty");
  const address=propertyAddress(x), specific=/[а-яa-z]{3}/i.test(x.address||"") && x.address.trim()!==x.city;
  const region=({"yandex:3937582230662276034":"Новосибирская область","yandex:6493469991093358976":"Омская область"})[x.id];
  const query=[specific?address:x.city||address,region,"Россия"].filter(Boolean).join(", ");
  const map="https://yandex.ru/maps/?text="+encodeURIComponent(query);
  const listingLink=srcLink(platformLinks(x)[0]?.url,"Открыть объявление","primary");
  const floor=[x.title,x.sub].join(" ").match(/(\d+)\s*\/\s*(\d+)\s*эт/i);
  const seller=({owner:"Собственник",agency:"Агентство"})[x.sellerType];
  const description=(x.sub||"").trim();
  const deal=/^(прямая продажа|встречная покупка)$/i.test(description);
  const kind=/^(Вторичка|Новостройка)$/i.test(description);
  const metrics=[
    ["Площадь",finite(x.area)?fmt(x.area)+" м²":""],["Комнаты",x.rooms],["Этаж",floor?floor[1]+" из "+floor[2]:""]
  ].filter(([,value])=>value);
  const facts=[
    ["Город",x.city],["Район",x.district],[deal?"Сделка":"Тип жилья",deal||kind?description:""],
    ["Продавец",[seller,x.sellerName].filter(Boolean).join(", ")],["Источник",x.source]
  ].filter(([,value])=>value);
  const more=description&&!kind&&!deal&&description!==x.title?`<p class="listing-description">${display(description)}</p>`:"";
  const follow=x.city?followControl("realty",x.city):"";
  main.innerHTML=`<article class="instrument-page listing-page">
    <nav class="listing-nav"><a href="${link("realty")}">← Недвижимость</a>${follow}</nav>
    <div class="listing-hero">
      <header class="listing-heading"><h1>${display(propertyName(x))}</h1><p>${display(address)}</p>
        ${x.metro?`<div class="listing-transit"><span>Метро</span>${metroCaption(x)}</div>`:""}</header>
      <figure class="property-gallery" aria-label="Фотографии квартиры"><div class="gallery-stage"></div><figcaption class="gallery-controls" hidden>
      <button type="button" class="gallery-prev" aria-label="Предыдущее фото"><i aria-hidden="true"></i></button><span class="gallery-index" aria-live="polite" aria-atomic="true"></span><button type="button" class="gallery-next" aria-label="Следующее фото"><i aria-hidden="true"></i></button>
    </figcaption></figure>
      <section class="property-summary" aria-label="Стоимость квартиры">
        <h2>${finite(x.price)?money(x.price):"Цена не указана"}</h2>${finite(x.priceM2)?`<p class="listing-unit">${money(x.priceM2)} за м²</p>`:""}
        ${metrics.length?`<dl class="listing-metrics">${metrics.map(([label,value])=>detailFact(label,value)).join("")}</dl>`:""}
        ${listingLink?`<div class="instrument-links">${listingLink}</div>`:""}
        <div class="listing-publication">${propertyPriceChart(x)}${platformButton(x)}</div>
      </section>
    </div>
    <div class="listing-details"><section class="listing-facts"><h2>О квартире</h2><dl class="instrument-facts">${facts.map(([label,value])=>detailFact(label,value)).join("")}</dl>${more}${centerJourney(x,listingMaps[x.id])}</section>
      ${propertyLocation(x,specific?address:(x.city||address),query,map)}</div>
  </article>`;
  mountListingGallery(x);
  const host=main.querySelector(".location-map");
  setListingMap(host,navigator.onLine||!host.querySelector(".location-preview"));
  if (!listingMaps[x.id] && query) {
    fetch(`/api/geocode?q=${encodeURIComponent(query)}`, { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(geo => {
        if (!geo || !finite(geo.lat) || !finite(geo.lon)) return;
        listingMaps[x.id] = { lat: Number(geo.lat), lon: Number(geo.lon), exact: Boolean(specific) };
        const factsBox = main.querySelector(".listing-facts");
        if (factsBox && !factsBox.querySelector(".center-journey")) {
          const journey = centerJourney(x, listingMaps[x.id]);
          if (journey) factsBox.insertAdjacentHTML("beforeend", journey);
        }
      })
      .catch(() => {});
  }
}
function info() {
  showPanel(
    "Источники и даты",
    `<p class="muted">Даты сохранённых данных приведены по московскому времени</p>${line("Рыночные курсы", decimalDate(metadata.market.updated.fx, true))}${line("Металлы и акции", decimalDate(metadata.market.updated.metals, true))}${line("Криптовалюта (CoinPaprika)", decimalDate(metadata.market.updated.crypto, true))}${line("Вклады и ставка ЦБ", decimalDate(metadata.deposits.updated, true))}${line("Объявления", decimalDate(metadata.realty.updated, true))}<p>У каждой котировки и графика указаны источник и дата</p><div class="link-row">${srcLink("https://www.cbr.ru/currency_base/daily/", "ЦБ РФ")}</div>`,
  );
}
function renderRoute(initial = false) {
  closeSavedMap();
  listingObserver?.disconnect();
  const [section,...tail]=location.hash.replace(/^#\/?/,"").split("?")[0].split("/");
  let objectId;
  try {objectId=decodeURIComponent(tail.join("/"))}catch{objectId=tail.join("/")}
  const rawDest = section || "home";
  const dest = rawDest === "cards" ? "accounts" : rawDest;
  const isNew = dest !== page;
  document
    .querySelectorAll("dialog.date-menu[open]")
    .forEach((calendar) => calendar.close());
  if (dialog.open) dialog.close();
  if (isNew) {
    state.sort = "";
    state.limit = 30;
  }
  page = dest;
  main.classList.toggle("overview-page", page === "home");
  if (!$("#navigation a"))
    $("#navigation").innerHTML = Object.entries(nav)
      .map(
        ([k, v]) =>
          `<a class="navitem" ${k === page ? 'aria-current="page"' : ""} href="${link(k)}">${v}</a>`,
      )
      .join("");
  $("#navigation")
    .querySelectorAll("a")
    .forEach((a) => {
      if (a.hash === link(page)) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  if(objectId && page==="accounts"){
    accountDetail(objectId);
  }else if (objectId && (listType[page] || page==="deposits" || page==="realty")) {
    if(page==="stocks" && !getAsset("stock", objectId) && getAsset("bond", objectId))assetDetail("bond:"+objectId);
    else if(listType[page])assetDetail(listType[page]+":"+objectId);
    else if(page==="realty")realtyDetail(objectId);
    else depositDetail(objectId);
  } else {
    main.innerHTML =
      page === "home"
        ? home()
        : listType[page]
          ? pageMarkets()
          : page === "accounts" ? accountsPage()
          : page === "deposits"
            ? depositPage()
            : page === "realty"
              ? realtyPage()
              : `${heading("Страница не найдена")}<a data-action="primary" class="btn" href="#/">На главную</a>`;
    if (page === "accounts") accountRows();
    if (page === "home") renderDashboardCharts();
    if (listType[page]) marketsRows();
    if (page==="fx") updateConverter();
    if (page === "deposits") {
      depositRows();
    }
    if (page === "realty") realtyRows();
  }
  if (!initial) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  animateIn(main);
  document.title = `${objectId ? main.querySelector("h1").textContent : nav[page] || "Страница не найдена"} — Монетка`;
  syncSegments();
  const navigation = $("#navigation");
  const activeLink = navigation.querySelector('[aria-current="page"]');
  if (activeLink && navigation.scrollWidth > navigation.clientWidth) {
    navigation.scrollLeft = activeLink.offsetLeft - (navigation.clientWidth - activeLink.offsetWidth) / 2;
  }
  lastPage = page;
}
function closeSheet() { dialog.close(); }
document.addEventListener("click", (e) => {
  const el = e.target.closest("button,a");
  if (!el) return;
  if(el.hasAttribute("data-platforms")){
    const x=realty.items.find(row=>String(row.id)===el.dataset.platforms);
    if(x)showPanel("Где посмотреть квартиру",platformMenu(x));
    return;
  }
  if (el.hasAttribute("data-market-view")) {
    marketView = el.dataset.marketView;
    try { localStorage.setItem('monetka.market.view',marketView); } catch {}
    for (const b of el.parentElement.querySelectorAll("button")) b.setAttribute("aria-pressed",String(b === el));
    marketsRows();
    syncSegments();
  } else if (el.matches("#convert-swap")) {
    state.fxFromRub = !state.fxFromRub;
    updateConverter();
  } else if (el.matches("[data-metal-unit],[data-exchange],[data-property-view]")) {
    const group = el.closest(".desk-tabs");
    for (const button of group.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button===el));
    syncSegments();
    if (el.hasAttribute("data-property-view")) {
      state.propertyView=el.dataset.propertyView;
      $("#realty-list").dataset.view=state.propertyView;
    } else {
      if (el.hasAttribute("data-exchange")) {state.exchange=el.dataset.exchange;state.limit=30;}
      else state.metalUnit=el.dataset.metalUnit;
      marketsRows();
    }
  } else if (el.matches(".calculation-toggle")) {
    const expanded = el.getAttribute("aria-expanded") !== "true";
    el.setAttribute("aria-expanded", String(expanded));
    document.getElementById(el.getAttribute("aria-controls")).inert = !expanded;
  } else if (el.matches("#close-panel,[data-close]")) closeSheet();
  else if (el.matches("[data-settings]")) { settings(el.dataset.settings || ""); }
  else if (el.matches("[data-key-rate]"))
    showPanel(
      "Ключевая ставка ЦБ",
      `<div class="readout">${fmt(deposits.keyRate.value)}%</div><p>Ставка, на которую банки ориентируются при расчёте процентов по кредитам и вкладам</p>${line("Дата данных", decimalDate(deposits.keyRate.meta.updated, true))}<div class="link-row">${srcLink("https://www.cbr.ru/hd_base/KeyRate/", "Банк России")}</div>`,
    );
  else if (el.matches("[data-crypto-info]"))
    showPanel(
      "О ценах",
      line("Котировки", "CoinPaprika") +
        line("Дата", decimalDate(groupStamp("crypto"), true)) +
        line("Пересчёт валют", "Курс ЦБ РФ на дату цены"),
    );
  else if (el.hasAttribute("data-stocks-tab")) {
    const nextTab = el.dataset.stocksTab || "stocks";
    if (nextTab !== state.stocksTab) {
      state.stocksTab = nextTab;
      state.sort = "";
      state.limit = 30;
      main.innerHTML = pageMarkets();
      marketsRows();
      syncSegments();
    }
  } else if (el.hasAttribute("data-crypto-unit")) {
    state.cryptoUnit = el.dataset.cryptoUnit === "RUB" ? "RUB" : "USD";
    try { localStorage.setItem("monetka.crypto.unit",state.cryptoUnit); } catch {}
    document
      .querySelectorAll("[data-crypto-unit]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(b.dataset.cryptoUnit === state.cryptoUnit),
        ),
      );
    marketsRows();
    $(".cover-figures").innerHTML = figureList("crypto");
    syncSegments();
  } else if(el.hasAttribute("data-room-pick")){
    state.rooms=state.rooms===el.dataset.roomPick?"":el.dataset.roomPick;state.limit=30;
    realtyRows();$(".cover-figures").innerHTML=figureList("realty");
  } else if (el.matches("[data-re-filters]")) $("#re-city")?.focus();
  else if (el.matches("[data-filter-reset]")) {
    resetCatalog();
  } else if (el.matches("[data-info]")) info();
  else if (el.hasAttribute("data-deposit")) location.hash = "/deposits/" + encodeURIComponent(el.dataset.deposit);
  else if (el.hasAttribute("data-asset")) {
    const key=el.dataset.asset,sep=key.indexOf(":");
    location.hash="/"+typeRoute[key.slice(0,sep)]+"/"+encodeURIComponent(key.slice(sep+1));
  }
  else if (el.hasAttribute("data-realty")) location.hash="/realty/"+encodeURIComponent(el.dataset.realty);
  else if (el.hasAttribute("data-range")) {
    const days = Number(el.dataset.range),
      scope = el.dataset.scope;
    if (scope === "detail") {
      state.detailPeriod = days;
      drawChart($("#detail-chart"), historyFor(state.asset,true), days, scope);
    } else setDashboardPeriod(scope, days);
    const next = document.querySelector(
      `[data-range="${days}"][data-scope="${scope}"]`,
    );
    if (!e.detail) next?.focus();
  } else if (el.hasAttribute("data-more")) {
    state.limit += 30;
    if (page === "realty") realtyRows();
    else if(page==="stocks"){
      const host=$("#market-list"),previous=host.querySelectorAll("[data-asset]").length,anchor=el.getBoundingClientRect().top;
      marketsRows();
      const added=[...host.querySelectorAll("[data-asset]")].slice(previous);
      if(added.length){
        const first=added[0];window.scrollBy(0,first.getBoundingClientRect().top-anchor);
        first.focus({preventScroll:true});
        if(!matchMedia("(prefers-reduced-motion: reduce)").matches)added.forEach((card,i)=>card.animate([{opacity:0,transform:"translateY(8px)"},{opacity:1,transform:"none"}],{duration:210,delay:Math.min(i,7)*22,fill:"backwards"}));
      }
    }else marketsRows();
  } else if (el.matches('a[href^="#/"]') && dialog.open) closeSheet();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      closeSheet();
  }
});
dialog.addEventListener("close", () => {
  if (dialog.open) return;
  dialog.querySelector(".sheet-actions")?.remove();
  bodyPanel.replaceChildren();
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
});
document.addEventListener("change", (e) => {
  const el = e.target;
  const prefs={"dep-bank":"bank","dep-sort":"depositSort","dep-view":"depositView","dep-trend":"depositTrend","re-trend":"realtyTrend","re-view":"propertyView","quote-exchange":"exchange","quote-unit":page==="crypto"?"cryptoUnit":"metalUnit","quote-spark":"sparks"};
  if(Object.hasOwn(prefs,el.id)||el.id==="quote-view"){
    if(el.id==="quote-view")marketView=el.value;
    else state[prefs[el.id]]=["dep-trend","re-trend","quote-spark"].includes(el.id)?el.value==="on":el.value;
    if(el.id.startsWith("dep-"))depositRows();
    else if(el.id.startsWith("re-"))realtyRows();
    else {
      try {localStorage.setItem("monetka.market.view",marketView);localStorage.setItem("monetka.market.sparks",state.sparks?"on":"off");localStorage.setItem("monetka.crypto.unit",state.cryptoUnit)}catch{}
      state.limit=30;marketsRows();
      if(page==="crypto")$(".cover-figures").innerHTML=figureList("crypto");
    }
    return;
  }
  if (el.id === "convert-code") {
    state.fxCode = el.value;
    updateConverter();
  } else if (el.id === "market-sort") {
    state.sort = el.value;
    state.limit = 30;
    marketsRows();

  } else if (["re-city", "re-rooms", "re-sort", "re-source", "re-seller"].includes(el.id)) {
    const key = {
      "re-city": "city",
      "re-rooms": "rooms",
      "re-sort": "sort",
      "re-source": "reSource",
      "re-seller": "seller",
    }[el.id];
    state[key] = el.value;
    state.limit = 30;
    realtyRows();
  }
});
document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.id === "convert-value") updateConverter();
  else if (el.id === "dep-amount" || el.id === "dep-term") {
    if(el.id==="dep-term")state.term=el.value!=="";
    const key = el.id === "dep-amount" ? "amount" : "months";
    if (el.value && el.validity.valid) state[key] = Number(el.value);
    depositRows();
  }
});
window.addEventListener("hashchange", () => renderRoute());
function installSelectFallback() {
  if (window.CSS?.supports("appearance", "base-select")) return;
  const picker = document.createElement("dialog");
  picker.className = "picker-window";
  picker.setAttribute("aria-labelledby", "picker-title");
  document.body.append(picker);
  let select,
    trigger,
    typed = "",
    timer;
  let pickerMotion = null,
    closing = false;
  function closePicker(after) {
    if (closing) return;
    closing = true;
    pickerMotion?.cancel();
    function finish() {
      picker.close();
      closing = false;
      after?.();
    }
    if (reduced()) return finish();
    pickerMotion = picker.animate(
      [
        { opacity: 1, transform: "translateY(0) scale(1)" },
        { opacity: 0, transform: "translateY(-5px) scale(.98)" },
      ],
      { duration: 135, easing: "ease-in", fill: "both" },
    );
    pickerMotion.onfinish = () => {
      pickerMotion.cancel();
      pickerMotion = null;
      finish();
    };
  }
  picker.addEventListener("cancel", (e) => {
    e.preventDefault();
    closePicker();
  });
  function enhance(root) {
    const controls = root.matches?.("select")
      ? [root]
      : Array.from(root.querySelectorAll?.("select") || []);
    for (const field of controls) {
      if (field.hidden || field.multiple) continue;
      const label =
        field.parentElement.firstChild?.textContent.trim() ||
        field.getAttribute("aria-label") ||
        "Выбор";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "select-fallback";
      b.setAttribute("aria-haspopup", "dialog");
      b.setAttribute("aria-expanded", "false");
      const sync = () => {
        const value = field.selectedOptions[0]?.textContent || "";
        b.innerHTML = `<span>${esc(value)}</span><i class="picker-chevron" aria-hidden="true"></i>`;
        b.setAttribute("aria-label", `${label}: ${value}`);
      };
      sync();
      field.hidden = true;
      field.after(b);
      field.addEventListener("change", sync);
      b.addEventListener("click", () => {
        select = field;
        trigger = b;
        picker.innerHTML = `<h2 id="picker-title">${esc(label)}</h2><div role="radiogroup" aria-labelledby="picker-title">${Array.from(field.options, (opt, i) => `<button type="button" role="radio" data-index="${i}" aria-checked="${opt.selected}" ${opt.disabled ? "disabled" : ""}><span>${esc(opt.textContent)}</span></button>`).join("")}</div>`;
        b.setAttribute("aria-expanded", "true");
        pickerMotion?.cancel();
        picker.showModal();
        if (!reduced())
          pickerMotion = picker.animate(
            [
              { opacity: 0, transform: "translateY(-7px) scale(.98)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 210, easing: "cubic-bezier(.18,.8,.25,1)" },
          );
        picker.querySelector('[aria-checked="true"]')?.focus();
      });
    }
  }
  picker.addEventListener("click", (e) => {
    const b = e.target.closest("[data-index]");
    if (b) {
      const original = select;
      original.selectedIndex = Number(b.dataset.index);
      closePicker(() =>
        original.dispatchEvent(new Event("change", { bubbles: true })),
      );
      return;
    }
    if (e.target === picker) {
      const r = picker.getBoundingClientRect();
      if (
        e.clientX < r.x ||
        e.clientX > r.right ||
        e.clientY < r.y ||
        e.clientY > r.bottom
      )
        closePicker();
    }
  });
  picker.addEventListener("keydown", (e) => {
    const opts = Array.from(
      picker.querySelectorAll("[data-index]:not([disabled])"),
    );
    let i = opts.indexOf(document.activeElement);
    if (e.key === "Home") i = 0;
    else if (e.key === "End") i = opts.length - 1;
    else if (e.key === "ArrowDown") i = (i + 1) % opts.length;
    else if (e.key === "ArrowUp") i = (i - 1 + opts.length) % opts.length;
    else if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey) {
      clearTimeout(timer);
      typed += e.key.toLocaleLowerCase("ru");
      timer = setTimeout(() => (typed = ""), 650);
      i = opts.findIndex((b) =>
        b.textContent.trim().toLocaleLowerCase("ru").startsWith(typed),
      );
    } else return;
    e.preventDefault();
    opts[i]?.focus();
  });
  picker.addEventListener("close", () => {
    typed = "";
    trigger?.setAttribute("aria-expanded", "false");
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
  });
  enhance(main);
  const observer = new MutationObserver((changes) =>
    changes.forEach((c) =>
      c.addedNodes.forEach((n) => {
        if (n.nodeType === 1) enhance(n);
      }),
    ),
  );
  observer.observe(main, { childList: true, subtree: true });
  observer.observe(bodyPanel, { childList: true, subtree: true });
}
const segmentControllers = new WeakMap();
function syncSegments(instant = false) {
  for (const group of document.querySelectorAll(
    "#navigation,.switches,.range,.desk-tabs,.view-modes,.account-kinds",
  )) {
    let control = segmentControllers.get(group);
    if (!control) {
      control = bindSegment(group);
      segmentControllers.set(group, control);
    }
    control(instant);
  }
}
function bindSegment(group) {
  const thumb = document.createElement("span");
  thumb.className = "segment-thumb";
  thumb.setAttribute("aria-hidden", "true");
  const tail = thumb.cloneNode(false);
  tail.classList.add("segment-tail");
  group.prepend(tail, thumb);
  group.classList.add("segmented");
  const items = () =>
    Array.from(group.querySelectorAll(":scope > a,:scope > button"));
  const active = () =>
    group.querySelector('[aria-current="page"],[aria-pressed="true"]');
  const geometry = (el, base) => {
    if (el.matches("button,a"))
      return {
        x: el.offsetLeft,
        y: el.offsetTop,
        w: el.offsetWidth,
        h: el.offsetHeight,
      };
    const r = el.getBoundingClientRect();
    return {
      x: r.left - base.left + group.scrollLeft,
      y: r.top - base.top + group.scrollTop,
      w: r.width,
      h: r.height,
    };
  };
  let drag = null,
    blockClick = false,
    initialized = false;
  function place(rect, direct) {
    for (const layer of [thumb, tail]) {
      layer.classList.toggle("tracking", direct);
      layer.style.width = rect.w + "px";
      layer.style.height = rect.h + "px";
      layer.style.transform = `translate3d(${rect.x}px,${rect.y}px,0)`;
    }
    if (!initialized) {
      thumb.getBoundingClientRect();
      initialized = true;
    }
  }
  function settle(instant = false) {
    const current = active();
    thumb.hidden = tail.hidden = !current;
    if (current && !drag)
      place(
        geometry(current, group.getBoundingClientRect()),
        instant || !initialized,
      );
  }
  if (group.id === "navigation" && typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => settle());
    observer.observe(group);
    items().forEach(item => observer.observe(item));
  }
  group.addEventListener("dragstart", (e) => e.preventDefault());
  group.addEventListener("pointerdown", (e) => {
    if (group.id === "navigation" && e.pointerType === "touch" && group.scrollWidth > group.clientWidth) return;
    const pressed = e.target.closest("button,a");
    if (
      !pressed ||
      !e.isPrimary ||
      e.button !== 0 ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.altKey
    )
      return;
    const base = group.getBoundingClientRect(),
      targets = items().map((el) => ({ el, ...geometry(el, base) }));
    const current = geometry(thumb, base);
    drag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      gripX:
        pressed === active()
          ? current.x +
            current.w / 2 -
            (e.clientX - base.left + group.scrollLeft)
          : 0,
      gripY:
        pressed === active()
          ? current.y + current.h / 2 - (e.clientY - base.top + group.scrollTop)
          : 0,
      base,
      targets,
      current,
      ready: false,
      chosen: pressed,
      wrap: targets.some((t) => Math.abs(t.y - targets[0].y) > 10),
    };
  });
  function track(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.startX,
      dy = e.clientY - drag.startY;
    if (!drag.ready) {
      if (Math.hypot(dx, dy) < 5) return;
      if (!drag.wrap && Math.abs(dy) > Math.abs(dx) * 1.4) {
        drag = null;
        return;
      }
      drag.ready = true;
      group.setPointerCapture(e.pointerId);
      group.classList.add("dragging");
    }
    const minX = Math.min(...drag.targets.map((t) => t.x)),
      maxX = Math.max(...drag.targets.map((t) => t.x + t.w));
    const minY = Math.min(...drag.targets.map((t) => t.y)),
      maxY = Math.max(...drag.targets.map((t) => t.y + t.h));
    const cx = Math.max(
      minX,
      Math.min(
        maxX,
        e.clientX - drag.base.left + group.scrollLeft + drag.gripX,
      ),
    );
    const cy = drag.wrap
      ? Math.max(
          minY,
          Math.min(
            maxY,
            e.clientY - drag.base.top + group.scrollTop + drag.gripY,
          ),
        )
      : drag.current.y + drag.current.h / 2;
    const dist = (t) =>
      Math.hypot(
        cx - t.x - t.w / 2,
        (cy - t.y - t.h / 2) * (drag.wrap ? 1.75 : 1),
      );
    const nearest = drag.targets.reduce((best, t) =>
      dist(t) < dist(best) ? t : best,
    );
    drag.chosen = nearest.el;
    // Blend each width around its centre so crossing a label boundary never resizes the pill abruptly.
    let weight = 0,
      weightedWidth = 0,
      weightedHeight = 0;
    for (const target of drag.targets) {
      const factor = 1 / Math.max(0.001, dist(target) ** 2);
      weight += factor;
      weightedWidth += target.w * factor;
      weightedHeight += target.h * factor;
    }
    const w = weightedWidth / weight,
      h = weightedHeight / weight;
    place(
      {
        x: Math.max(minX, Math.min(maxX - w, cx - w / 2)),
        y: Math.max(minY, Math.min(maxY - h, cy - h / 2)),
        w,
        h,
      },
      true,
    );
  }
  function release(e, cancelled = false) {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.ready && !cancelled) track(e);
    const end = drag;
    drag = null;
    group.classList.remove("dragging");
    if (group.hasPointerCapture(e.pointerId))
      group.releasePointerCapture(e.pointerId);
    if (end.ready) {
      blockClick = true;
      setTimeout(() => {
        blockClick = false;
      }, 0);
      if (!cancelled) {
        place(geometry(end.chosen, group.getBoundingClientRect()), false);
        end.chosen.click();
      } else settle();
    }
  }
  group.addEventListener("pointermove", track);
  group.addEventListener("pointerup", (e) => release(e));
  group.addEventListener("pointercancel", (e) => release(e, true));
  group.addEventListener("lostpointercapture", (e) => {
    if (e.target === group) release(e, true);
  });
  group.addEventListener("pointerleave", () => {
    if (drag && !drag.ready) drag = null;
  });
  group.addEventListener(
    "click",
    (e) => {
      if (blockClick && e.isTrusted) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      const item = e.target.closest("button,a");
      if (item && !e.metaKey && !e.ctrlKey) {
        place(geometry(item, group.getBoundingClientRect()), false);
        if (!reduced() && (e.detail || blockClick)) {
          for (const animation of item.getAnimations())
            if (animation.id === "segment-press") animation.cancel();
          item.animate(
            [
              { scale: ".975" },
              { scale: "1.035", offset: 0.42 },
              { scale: ".997", offset: 0.78 },
              { scale: "1" },
            ],
            { id: "segment-press", duration: 335, easing: "ease-out" },
          );
        }
      }
    },
    true,
  );
  group.addEventListener("keydown", (e) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
    const all = items(),
      index = all.indexOf(document.activeElement);
    if (index < 0) return;
    e.preventDefault();
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? all.length - 1
          : (index + (e.key === "ArrowRight" ? 1 : -1) + all.length) %
            all.length;
    all[next].focus();
    all[next].click();
  });
  return settle;
}
window.addEventListener("resize", () => syncSegments(true));
document.fonts.ready.then(() => syncSegments(true));
const marketSections = {
  fx: { title: "Валюты", subject: "Курсы к рублю", mark: "₽", defaults: ["USD","EUR"], chart: "USD" },
  deposits: { title: "Вклады", subject: "Избранные банки", defaults: ["Альфа-Банк","ВТБ","Газпромбанк"] },
  crypto: { title: "Криптовалюта", subject: "Котировки монет", defaults: ["bitcoin","ethereum"], chart: "bitcoin" },
  stocks: { title: "Акции", subject: "Котировки компаний", defaults: ["SBER","GAZP"], chart: "SBER" },
  metals: { title: "Металлы", subject: "Цена за грамм", defaults: ["XAU","XAG"], chart: "XAU" },
  realty: { title: "Недвижимость", subject: "Объявления по городам", defaults: ["Санкт-Петербург"] },
  rate: { title: "Ключевая ставка", subject: "Банк России", defaults: [] }
};
const pluralRules = new Intl.PluralRules("ru");
function counted(value,one,few,many) {
  const form = pluralRules.select(value);
  return `${fmt(value)} ${form === "one" ? one : form === "few" ? few : many}`;
}
const sectionMedia = { accounts: "v2/covers/accounts.webp", fx: "v2/covers/fx.webp", deposits: "v2/covers/deposits.webp", crypto: "v2/covers/crypto.webp", stocks: "v2/covers/stocks.webp", bonds: "v2/covers/bonds.webp", ofz: "v2/covers/ofz.webp", metals: "v2/covers/metals.webp", realty: "v2/covers/realty.webp" };
function sectionFigures(section) {
  const quote = (type, id, label) => {
    const item = getAsset(type,id);
    return item && [label,getValue(type,item)];
  };
  switch (section) {
    case "fx": return [quote("fx","USD","Доллар США"),quote("fx","EUR","Евро")];
    case "crypto": {
      const unit=state.cryptoUnit, rate=unit==="RUB"?fxRateOn(metadata.market.updated.crypto):1;
      const sum=key=>byType.crypto.every(x=>finite(x[key])) && finite(rate) ? byType.crypto.reduce((a,x)=>a+Number(x[key]),0)*rate : null;
      return [[`Капитализация ${counted(byType.crypto.length,"монеты","монет","монет")}`,compactAmount(sum("marketCap"),unitSymbol[unit])],["Оборот за 24 часа",compactAmount(sum("volume"),unitSymbol[unit])]];
    }
    case "metals": return [quote("metal","XAU","Золото за грамм"),quote("metal","XAG","Серебро за грамм")];
    case "deposits": return [["Банков",fmt(new Set(deposits.items.map(d => d.bank)).size)],["Вкладов и счетов",fmt(deposits.items.length)]];
    case "stocks": {
      const rising=byType.stock.filter(x=>finite(x.change24h) && x.change24h>0).length;
      const falling=byType.stock.filter(x=>finite(x.change24h) && x.change24h<0).length;
      return [["Выросли за день",counted(rising,"бумага","бумаги","бумаг")],["Снизились за день",counted(falling,"бумага","бумаги","бумаг")]];
    }
    case "realty": return [["Москва · средняя цена м²",money(realty.stats.moscow?.avgM2)],["Россия · медиана за квартиру",money(realty.stats.russia?.median)]];
    default: return [];
  }
}
function spotlight(section) {
  const type=section==="stocks"?"stock":"crypto";
  const items=byType[type].filter(x=>finite(dailyPercent(type,x)) && (type!=="stock" || !state.exchange || x.market===state.exchange));
  items.sort((a,b)=>dailyPercent(type,b)-dailyPercent(type,a));
  if(!items.length)return "";
  return [items[0],items.at(-1)].map((x,i)=>`<button class="market-stat spotlight" data-asset="${esc(type+":"+itemId(type,x))}"><span>${i?"Слабее всех за день":"Сильнее всех за день"}</span><strong data-link-label>${display(getName(type,x))}</strong><small>${change(dailyPercent(type,x))}</small><i aria-hidden="true">›</i></button>`).join("");
}
function figureList(section) {
  if(section==="stocks"||section==="crypto")return spotlight(section);
  if(section==="realty")return `<div class="property-picks">${["1","2","3"].map(n=>`<button data-room-pick="${n}" aria-pressed="${state.rooms===n}">${n}-комн.</button>`).join("")}<button data-action="secondary" data-re-filters>Все фильтры</button></div>`;
  return sectionFigures(section).filter(Boolean).map(([name,value],i)=>`<button type="button" class="market-stat" data-market-stat="${section}" data-index="${i}"><span>${display(name)}</span><strong data-link-label>${display(value)}</strong><i aria-hidden="true">›</i></button>`).join("");
}
function housingOverview(){
  const listings=Array.from(publications.values(),rows=>rows[0]);
  const prices=listings.filter(x=>Number(x.price)>0 && Number(x.area)>0).map(x=>x.price/x.area).sort((a,b)=>a-b);
  const mid=Math.floor(prices.length/2), median=prices.length%2?prices[mid]:(prices[mid-1]+prices[mid])/2;
  return `<div class="cover-summary"><div><small>Городов в подборке</small><strong>${new Set(listings.map(x=>x.city).filter(Boolean)).size}</strong></div>${prices.length?`<div><small>Медиана за м² в подборке</small><strong>${money(Math.round(median))}</strong></div>`:""}</div>`;
}
function sectionBanner(section) {
  const title =
    section === "deposits"
      ? "Вклады банков"
      : section === "stocks"
        ? "Акции и облигации"
        : nav[section];
  if (section === "stocks") {
    const hints = {
      stocks: "Доля в компании: доходность выше, но цена может сильно меняться.",
      corp: "Долг компании с регулярными купонами и возвратом номинала в срок. Риск ниже акций.",
      ofz: "Государственные облигации РФ. Минимальный риск, доходность ниже корпоративных бумаг и акций.",
    };
    const tabs = marketTabs(
      "data-stocks-tab",
      [["stocks", "Акции"], ["corp", "Облигации"], ["ofz", "ОФЗ"]],
      state.stocksTab,
      "Тип бумаг",
    );
    return `<header class="market-cover cover-stocks bank-banner"><div class="bank-intro"><h1>${display(title)}</h1><div class="stocks-banner-controls">${tabs}<p class="stocks-hint">${hints[state.stocksTab] || hints.stocks}</p></div></div><div class="cover-art" aria-hidden="true"><img alt="" decoding="async" src="${sectionMedia[state.stocksTab === "corp" ? "bonds" : state.stocksTab === "ofz" ? "ofz" : "stocks"] || sectionMedia.stocks}"></div></header>`;
  }
  return `<header class="market-cover cover-${section}"><h1>${display(title)}</h1>${section==="fx" ? fxConverter() : section==="realty" ? housingOverview() : `<div class="cover-figures">${figureList(section)}</div>`}${section==="metals" ? `<small class="metal-source">Цены Банка России на ${decimalDate(metadata.market.updated.metals,true)}</small>` : ""}<div class="cover-art" aria-hidden="true"><img alt="" decoding="async" src="${sectionMedia[section]}"></div></header>`;
}

document.addEventListener("click",e=>{
 const button=e.target.closest("[data-market-stat]");if(!button)return;
 const section=button.dataset.marketStat,index=Number(button.dataset.index);
 const reveal=el=>{if(!el)return;el.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"});el.focus({preventScroll:true})};
 if(section==="fx"){const select=$("#convert-code");select.value=index?"EUR":"USD";select.dispatchEvent(new Event("change",{bubbles:true}));reveal($("#convert-value"));return}
 if(section==="stocks"||section==="crypto"){const select=$("#market-sort");select.value=section==="stocks"?(index?"down":"up"):(index?"volume":"cap");select.dispatchEvent(new Event("change",{bubbles:true}));reveal($("#market-list button"));return}
 if(section==="metals"){const tile=document.querySelector('.market-item[data-metal="'+(index?"XAG":"XAU")+'"]');tile?.click();return}
 if(section==="deposits"){
   if(index){reveal($("#dep-amount"));return}
   const banks=[...new Set(deposits.items.map(x=>x.bank))];
   showPanel("Вклады по банкам",'<div class="hero-bank-list">'+banks.map(bank=>{
     const offers=deposits.items.filter(x=>x.bank===bank).sort((a,b)=>b.rate-a.rate);
     const offer=offers[0];return '<button data-deposit="'+esc(offer.id)+'">'+brandSign("bank",bank,bank[0])+'<span><b>'+display(bank)+'</b><small>'+display(offer.name)+'</small></span><strong>'+fmt(offer.rate)+'%</strong></button>'
   }).join("")+'</div>');return
 }
 if(section==="realty"){
   const [label,amount]=sectionFigures("realty")[index];
   showPanel(label,'<div class="housing-summary"><strong>'+display(amount)+'</strong><p>'+ (index?"Медианная стоимость квартиры по России. Половина квартир в выборке стоит дешевле этой суммы, половина — дороже.":"Средняя стоимость одного квадратного метра жилья в Москве.")+'</p><button data-action="primary" type="button" class="btn" data-re-filters>Подобрать квартиру</button></div>');
 }
});

const preferenceKey = "monetka.dashboard.v1";
const catalogs = {};
function rebuildCatalogs() {
  for (const key of Object.keys(marketSections)) {
    if (key === "deposits" || key === "realty") {
      const names = key === "deposits" ? deposits.items.map(d => d.bank) : realty.items.map(x => x.city);
      catalogs[key] = [...new Set(names.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru")).map(s => [s, s]);
    } else {
      const t = listType[key];
      catalogs[key] = t ? byType[t].map(x => [itemId(t, x), getName(t, x)]) : [];
    }
  }
}
rebuildCatalogs();
const unique = list => [...new Set(list)];
function defaultDashboard() {
  return Object.keys(marketSections).map(key => ({
    key, size: ["deposits","rate"].includes(key)?"square":"wide", visible: ["fx","deposits"].includes(key), ids: [...marketSections[key].defaults],
    chart:key==="fx"?"USD":"",period:30,
    periods: {}
  }));
}
function canShowWidgetChart(w,id){
  const type=listType[w.key];
  if(type)return Boolean(getAsset(type, id) || historyFor(type+":"+id));
  if(w.key==="rate")return id==="rate" && !!historyFor("rate:rate");
  if(w.key==="realty"){
    const listing=realty.items.find(x=>String(x.id)===id);
    return Number(listing?.price)>0 && Number(listing?.pricePrev)>0;
  }
  return w.key==="deposits";
}
function availableCharts(w){
  if(w.key==="rate")return canShowWidgetChart(w,"rate")?["rate"]:[];
  const ids=w.key==="realty"
    ? w.ids.flatMap(city=>realty.items.filter(x=>x.city===city).slice(0,3).map(x=>String(x.id)))
    : w.ids;
  return ids.filter(id=>canShowWidgetChart(w,id));
}
function normalizeWidget(widget) {
  const chartIds = availableCharts(widget);
  if(!chartIds.includes(widget.chart))widget.chart="";
}
function validPeriod(p) {
  return [7,30,92].includes(p) || (p && typeof p.from === "string" && typeof p.to === "string" &&
    /^\d{4}-\d\d-\d\d$/.test(p.from) && /^\d{4}-\d\d-\d\d$/.test(p.to) && p.from <= p.to);
}
function validWidth(n){return Number.isFinite(n) && n>=230 && n<=2400 ? n : 0}
function loadDashboard() {
  const base = defaultDashboard();
  try {
    const stored = JSON.parse(localStorage.getItem(preferenceKey));
    if (Array.isArray(stored)) {
      const keys = unique(stored.map(row => row?.key).filter(key => Object.hasOwn(marketSections,key)));
      return [...keys,...base.map(w => w.key).filter(k => !keys.includes(k))].map(key => {
        const original = base.find(w => w.key === key);
        const row = stored.find(w => w?.key === key);
        if (!row) return original;
        const ids = Array.isArray(row.ids) ? unique(row.ids.filter(id => catalogs[key].some(([value]) => value === id))) : original.ids;
        const chartIds=availableCharts({key,ids});
        const chart=row.chartVisible===false?"":chartIds.includes(row.chart)?row.chart:row.chartVisible?chartIds[0]||"":"";

        const periods = Object.fromEntries(chartIds.filter(id => validPeriod(row.periods?.[id])).map(id => [id,row.periods[id]]));
        const w = {key,span:validSpan(row.span),openSpan:validSpan(row.openSpan),width:validWidth(row.width),openWidth:validWidth(row.openWidth),columns:[1,2,3,4].includes(row.columns)?row.columns:0,size:["wide","square"].includes(row.size)?row.size:original.size,visible: row.visible === true,ids,chart,period:validPeriod(row.period) ? row.period : 30,periods};
        normalizeWidget(w);
        return w;
      });
    }
    const legacy = JSON.parse(localStorage.getItem("monetka.overview.quotes.v2"));
    if (Array.isArray(legacy)) {
      for (const w of base) {
        if (w.key === "deposits") continue;
        w.ids = catalogs[w.key].map(pair => pair[0]).filter(id => legacy.includes(id));
        w.visible = w.key === "rate" ? legacy.includes("rate") : !!w.ids.length;
        normalizeWidget(w);
      }
    }
  } catch {}
  return base;
}
const spans=[3,4,6,8,9,12];
const spanNames=["¼","⅓","½","⅔","¾","Целиком"];
let dashboard = loadDashboard();
let draft = null;
function followControl(key,id,mainAction=false) {
  const w = dashboard.find(item => item.key === key);
  const included = w.visible && w.ids.includes(id);
  const label = key === "deposits" ? "Банк" : key === "realty" ? "Город" : "Актив";
  return `<button type="button" class="follow-control" data-action="${mainAction && !included ? "primary" : "secondary"}" ${mainAction ? "data-main-follow" : ""} data-follow="${key}" data-follow-id="${esc(id)}" aria-pressed="${included}"><span aria-hidden="true">${included ? "★" : "☆"}</span>${included ? label+" в моём обзоре" : "Добавить "+label.toLowerCase()+" в обзор"}</button>`;
}
function attachFollow(key,id,anchor) {
  anchor?.insertAdjacentHTML("afterend",followControl(key,id));
}
function persistDashboard() {
  try { localStorage.setItem(preferenceKey,JSON.stringify(dashboard)); } catch {}
}
function applyVisibleOrder(widgets,keys){
  const items=new Map(widgets.map(w=>[w.key,w]));
  let i=0;
  widgets.splice(0,widgets.length,...widgets.map(w=>w.visible?items.get(keys[i++]):w));
}
const layoutMotion=new WeakMap();
function widgetRects(grid) {
  return new Map(Array.from(grid?.querySelectorAll(":scope > .watch-widget")||[],card=>[card.dataset.widget,card.getBoundingClientRect()]));
}
function animateLayout(grid,before,reveal=false,skip=null) {
  if(!grid || reduced())return;
  for(const card of grid.querySelectorAll(":scope > .watch-widget")){
    if(card===skip)continue;
    const old=before.get(card.dataset.widget);
    if(!old)continue;
    layoutMotion.get(card)?.cancel();
    const now=card.getBoundingClientRect(), x=old.left-now.left, y=old.top-now.top;
    const right=reveal?Math.max(0,now.width-old.width):0, bottom=reveal?Math.max(0,now.height-old.height):0;
    if(Math.abs(x)+Math.abs(y)+right+bottom<2)continue;
    const from={transform:`translate(${x}px,${y}px)`},to={transform:"none"};
    if(right || bottom){
      from.clipPath=`inset(0 ${right}px ${bottom}px 0 round 20px)`;
      to.clipPath="inset(0 round 20px)";
    }
    layoutMotion.set(card,card.animate([from,to],{duration:reveal?280:200,easing:"cubic-bezier(.2,.75,.2,1)"}));
  }
}
// Measure in card coordinates so a moving widget and its contents can animate independently.
const quoteParts=[".overview-name",".readout",".chart-caption",".row-chart-toggle"];
const quoteMotion=new WeakMap();
function quotePositions(card,stop=false){
  const origin=card.getBoundingClientRect(), positions=new Map();
  for(const item of card.querySelectorAll(".overview-item")){
    const parts=quoteParts.map(selector=>{
      const el=item.querySelector(selector);
      if(!el)return null;
      if(stop)quoteMotion.get(el)?.cancel();
      const box=el.getBoundingClientRect();
      return {el,x:box.left-origin.left,y:box.top-origin.top,width:box.width,height:box.height};
    });
    positions.set(item.dataset.quoteId,parts);
  }
  return positions;
}
function animateQuotes(card,before){
  if(!before)return;
  for(const [id,parts] of quotePositions(card,true)){
    const old=before.get(id);
    if(!old)continue;
    parts.forEach((part,i)=>{
      const prior=old[i];
      if(!part?.width || !part.height || !prior?.width || !prior.height)return;
      const {el,x,y,width,height}=part;
      const price=el.classList.contains("readout");
      const scale=price?prior.height/height:1;
      const right=price && getComputedStyle(el).textAlign==="right";
      const dx=prior.x-x+(right?prior.width-width:0),dy=prior.y-y+(prior.height-height)/2;
      if(Math.abs(dx)+Math.abs(dy)<.5 && Math.abs(1-scale)<.01)return;
      const origin=right?"right center":"left center";
      quoteMotion.set(el,el.animate([
        {transformOrigin:origin,transform:`translate(${dx}px,${dy}px) scale(${scale})`},
        {transformOrigin:origin,transform:"none"}
      ],{duration:280,easing:"cubic-bezier(.2,.75,.2,1)"}));
    });
  }
}
function validSpan(n){return Number.isInteger(n) && n>=2 && n<=12?n:0}
function snapTargets(grid,start){
  const gap=parseFloat(getComputedStyle(grid).columnGap)||0, step=(grid.clientWidth+gap)/12;
  const origin=Math.round(start/step);
  const widths=new Set([...spans,...spans.map(end=>end-origin).filter(n=>n>=2 && n*step-gap>=220)]);
  return Array.from(widths,span=>({span,width:step*span-gap}));
}
function closestTarget(targets,width){
  return targets.reduce((best,t)=>Math.abs(t.width-width)<Math.abs(best.width-width)?t:best);
}
function bestSpan(grid,width){
  return closestTarget(snapTargets(grid,0),width).span;
}
function setCardSpan(card,n){
  card.style.setProperty("--widget-width",`calc(${n/12*100}% - var(--overview-gap) * ${1-n/12})`);
}
function nextChartSpan(span){return span>6?span:spans.find(n=>n>span)||12}
function minimumCardSpan(grid){
  const gap=parseFloat(getComputedStyle(grid).columnGap)||0;
  return Math.max(2,Math.ceil(12*(212+gap)/(grid.clientWidth+gap)));
}
function fitOverview(grid){
  if(grid.hasAttribute("data-handling"))return;
  const cards=[...grid.querySelectorAll(":scope > .watch-widget")];
  const base=cards.map(card=>Number(card.dataset.span)||(Number(card.dataset.width)?bestSpan(grid,Number(card.dataset.width)):Number(card.dataset.columns)*3||4));
  const open=cards.map(card=>card.dataset.chartOpen==="true");
  const fixed=cards.map((card,i)=>open[i]?Number(card.dataset.openSpan):0);
  const widths=base.map((value,i)=>fixed[i]||(open[i]?nextChartSpan(value):value));
  const min=minimumCardSpan(grid);
  // Pack each original row independently. Explicit sizes and open charts are protected.
  for(let first=0;first<cards.length;){
    let end=first,used=0,desired=0,capacity=0;
    while(end<cards.length && used+(fixed[end]||base[end])<=12){
      used+=fixed[end]||base[end];
      desired+=widths[end];
      if(!open[end])capacity+=Math.max(0,widths[end]-min);
      end++;
    }
    let excess=desired-12;
    if(excess>0 && excess<=capacity){
      while(excess--){
        let largest=-1;
        for(let i=first;i<end;i++)if(!open[i] && widths[i]>min && (largest<0||widths[i]>widths[largest]))largest=i;
        widths[largest]--;
      }
    }
    first=end;
  }
  cards.forEach((card,i)=>setCardSpan(card,widths[i]));
}
// Starting from the captured row on each move lets a reversed gesture restore every neighbour.
function resizeRow(original,index,edge,wanted,minimum){
  const widths=original.slice(),delta=wanted-original[index];
  const next=index+edge;
  widths[index]=wanted;
  if(delta<=0){
    if(next>=0 && next<widths.length)widths[next]-=delta;
    return widths;
  }
  const total=original.reduce((a,b)=>a+b,0);
  let last=widths.length-1,occupied=total+delta;
  if(edge>0){
    // Return a displaced card to its own preferred width on the following row.
    let capacity=0;
    for(let i=next;i<=last;i++)capacity+=Math.max(0,original[i]-minimum);
    while(last>index && occupied-capacity>12){
      occupied-=original[last];capacity-=Math.max(0,original[last]-minimum);last--;
    }
  }
  let required=edge<0?delta:Math.max(0,occupied-12);
  for(let i=next;required>0 && i>=0 && i<=last;i+=edge){
    const give=Math.min(required,Math.max(0,widths[i]-minimum));
    widths[i]-=give;required-=give;
  }
  if(edge<0 && required>0){
    const prefix=original.slice(0,index).reduce((a,b)=>a+b,0);
    if(prefix+wanted>12){
      for(let i=0;i<index;i++)widths[i]=original[i];
    }else widths[index]-=required;
  }
  return widths;
}
window.addEventListener("resize",()=>{const grid=main.querySelector(".widget-grid[data-packed]");if(grid)fitOverview(grid)});
// Group the dragged card's possible insertion positions by the flex row it will actually occupy.
function widgetDropRows(grid,cards,card){
  const gap=parseFloat(getComputedStyle(grid).columnGap)||0;
  const width=grid.getBoundingClientRect().width,dragWidth=parseFloat(getComputedStyle(card).width);
  const others=cards.filter(el=>el!==card);
  const rows=new Map();
  let left=0,row=0;
  for(let index=0;index<=others.length;index++){
    const wraps=left>0 && left+dragWidth>width+.25;
    const targetRow=row+Number(wraps);
    if(!rows.has(targetRow))rows.set(targetRow,[]);
    rows.get(targetRow).push({index,center:(wraps?0:left)+dragWidth/2});
    if(index===others.length)break;
    const nextWidth=parseFloat(getComputedStyle(others[index]).width);
    if(left>0 && left+nextWidth>width+.25){row++;left=0}
    left+=nextWidth+gap;
  }
  return [...rows].map(([number,slots])=>({number,slots}));
}
// Enter the next row with a short gesture. Further rows follow the physical travel distance.
function rowAfterDrag(tops,home,previous,travel){
  const step=Math.sign(travel);
  if(!step)return home;
  let row=home;
  while(row+step>=0 && row+step<tops.length){
    const returning=(previous-row)*step>0;
    const threshold=Math.abs(tops[row]-tops[home])+(returning?12:24);
    if(Math.abs(travel)<threshold)break;
    row+=step;
  }
  return row;
}
const singleColumnOverview=matchMedia("(max-width:650px)");
function bindWidgetGestures(grid,widgets){
  let drag;
  const controls="a,button,input,select,label,textarea,dialog,.watch-chart,[role=slider]";
  const edge=(rect,x)=>singleColumnOverview.matches?0:x>=rect.right-12?1:x<=rect.left+12 && rect.left>grid.getBoundingClientRect().left+2?-1:0;
  function drawGuides(d){
    const bounds=grid.getBoundingClientRect(), w=grid.clientWidth,h=grid.clientHeight;
    const columns=new Set([0,w]),rows=new Set([0,h]),active=[];
    const box=d.card.getBoundingClientRect(), left=box.left-bounds.left,right=box.right-bounds.left;
    if(!singleColumnOverview.matches){
      const origin=d.edge?(d.edge>0?left:right):0;
      for(const t of d.targets){
        const x=origin+(d.edge<0?-1:1)*t.width;
        if(x>0 && x<w)columns.add(Math.round(x));
      }
    }
    for(const card of grid.querySelectorAll(":scope > .watch-widget")){
      rows.add(card.offsetTop);
      if(!d.edge)columns.add(card.offsetLeft);
    }
    const vertical=x=>"M"+x+" 0V"+h, horizontal=y=>"M0 "+y+"H"+w;
    for(const x of columns){
      if((d.edge>=0 && Math.abs(x-right)<2) || (d.edge<=0 && Math.abs(x-left)<2))active.push(vertical(x));
    }
    if(!d.edge && d.previewIndex!==d.homeIndex){
      active.push(horizontal(d.card.offsetTop),vertical(d.card.offsetLeft));
    }
    d.guides.firstElementChild.setAttribute("d",[...Array.from(columns,vertical),...Array.from(rows,horizontal)].join(" "));
    d.guides.lastElementChild.setAttribute("d",active.join(" "));
  }
  function start(d){
    if(drag!==d||!grid.isConnected)return;
    d.active=true;grid.setPointerCapture(d.id);
    d.cards=[...grid.querySelectorAll(":scope > .watch-widget")];
    d.slots=d.cards.map(card=>({left:card.offsetLeft,top:card.offsetTop,width:card.offsetWidth,height:card.offsetHeight}));
    d.homeIndex=d.previewIndex=d.cards.indexOf(d.card);
    d.clientX=d.x;d.clientY=d.y;
    if(!d.edge){
      d.rows=widgetDropRows(grid,d.cards,d.card);
      d.homeRow=d.rows.findIndex(row=>row.slots.some(slot=>slot.index===d.homeIndex));
      const tops=[...new Set(d.slots.map(slot=>slot.top))];
      d.rowTops=d.rows.map(row=>tops[row.number]??(tops.at(-1)+d.card.offsetHeight));
    }
    const selection=window.getSelection();
    if(selection?.rangeCount && selection.containsNode(grid,true))selection.removeAllRanges();
    d.card.getAnimations().forEach(a=>a.cancel());
    d.card.classList.add(d.edge?"sizing-card":"moving-card");
    d.targets=snapTargets(grid,0);
    d.guides=document.createElementNS("http://www.w3.org/2000/svg","svg");
    d.guides.classList.add("layout-guides");d.guides.setAttribute("aria-hidden","true");
    d.guides.innerHTML='<path/><path class="aligned-guide"/>';
    if(d.edge){
      for(const card of d.cards)layoutMotion.get(card)?.cancel();
      const gap=parseFloat(getComputedStyle(grid).columnGap)||0;
      d.step=(grid.clientWidth+gap)/12;
      d.row=d.cards.filter((card,i)=>d.slots[i].top===d.slots[d.homeIndex].top);
      d.rowIndex=d.row.indexOf(d.card);
      d.original=d.row.map(card=>Math.round((card.getBoundingClientRect().width+gap)/d.step));
      const origin=d.original.slice(0,d.rowIndex).reduce((a,b)=>a+b,0);
      d.maximum=d.edge>0?12-origin:origin+d.original[d.rowIndex];
      d.neighbourMin=minimumCardSpan(grid);
      d.minimum=Math.min(d.original[d.rowIndex],d.neighbourMin);
      d.targets=Array.from({length:d.maximum-d.minimum+1},(_,i)=>({span:i+d.minimum,width:(i+d.minimum)*d.step-gap}));
    }
    grid.append(d.guides);drawGuides(d);
  }
  function moveCard(d){
    const dx=d.clientX-d.x,dy=d.clientY-d.y+scrollY-d.scroll;
    const slot=d.slots[d.homeIndex],length=Math.hypot(dx,dy);
    // Compare the leading edge against the original slots. Animated neighbours never become moving targets.
    const project=(delta,size)=>length?delta/length*Math.max(0,size/2-12):0;
    const x=slot.left+slot.width/2+dx+project(dx,slot.width);
    const y=slot.top+slot.height/2+dy+project(dy,slot.height);
    let index=d.previewIndex;
    d.vertical=Math.abs(dy)>Math.abs(dx)*(d.vertical ? .75 : 1.15);
    if(d.vertical){
      const previous=d.rows.findIndex(row=>row.slots.some(slot=>slot.index===index));
      const row=rowAfterDrag(d.rowTops,d.homeRow,previous,dy);
      const center=slot.left+slot.width/2+dx;
      const candidates=d.rows[row].slots;
      const preferred=candidates.find(p=>p.index===(row===d.homeRow?d.homeIndex:index)) || candidates[0];
      index=candidates.reduce((best,p)=>Math.abs(p.center-center)<Math.abs(best.center-center)?p:best,preferred).index;
      if(d.rows.length===1 && Math.abs(dy)>=(d.previewIndex===d.homeIndex?24:12)){
        index=Math.max(0,Math.min(d.cards.length-1,d.homeIndex+Math.sign(dy)));
      }
    }else{
      const distance=r=>{
        const gapX=Math.max(r.left-x,0,x-r.left-r.width);
        const pointGapY=Math.max(r.top-y,0,y-r.top-r.height);
        const gapY=Math.max(r.top-slot.top-dy-slot.height,0,slot.top+dy-r.top-r.height)+Math.min(12,pointGapY*.06);
        return Math.hypot(gapX,gapY);
      };
      for(let i=0;i<d.slots.length;i++){
        if(distance(d.slots[i])+5<distance(d.slots[index]))index=i;
      }
    }
    if(index!==d.previewIndex){
      const before=widgetRects(grid);
      const others=d.cards.filter(card=>card!==d.card);
      grid.insertBefore(d.card,others[index]||d.guides);
      d.previewIndex=index;
      animateLayout(grid,before,false,d.card);
    }
    d.card.style.translate=`${dx+slot.left-d.card.offsetLeft}px ${dy+slot.top-d.card.offsetTop}px`;
    drawGuides(d);
  }
  function scrollAtEdge(d){
    d.frame=0;
    if(drag!==d||!grid.isConnected)return;
    const speed=d.clientY<54?-Math.ceil((54-d.clientY)/5):d.clientY>innerHeight-54?Math.ceil((d.clientY-innerHeight+54)/5):0;
    if(!speed)return;
    const old=scrollY;window.scrollBy(0,Math.max(-18,Math.min(18,speed)));
    if(scrollY!==old){moveCard(d);d.frame=requestAnimationFrame(()=>scrollAtEdge(d))}
  }
  function drop(e,cancel){
    if(!drag||e.pointerId!==drag.id)return;
    const d=drag;drag=null;clearTimeout(d.timer);cancelAnimationFrame(d.frame);
    grid.removeAttribute("data-handling");d.guides?.remove();
    window.removeEventListener("blur",cancelGesture);
    window.removeEventListener("keydown",escapeGesture);
    if(grid.hasPointerCapture(d.id))grid.releasePointerCapture(d.id);
    if(!d.active)return;
    const before=widgetRects(grid);
    d.card.classList.remove("moving-card","sizing-card");d.card.style.removeProperty("translate");
    if(!cancel && d.edge && d.finalWidths && d.finalWidths.some((n,i)=>n!==d.original[i])){
      d.row.forEach((card,i)=>{
        const open=card.dataset.chartOpen==="true";
        const key=open?"openSpan":"span",value=d.finalWidths[i];
        const widget=widgets.find(w=>w.key===card.dataset.widget);
        card.dataset[key]=value;widget[key]=value;
      });
    }else if(!d.edge && d.previewIndex!==d.homeIndex){
      if(cancel)grid.insertBefore(d.card,d.cards[d.homeIndex+1]||null);
      else applyVisibleOrder(widgets,[...grid.querySelectorAll(":scope > .watch-widget")].map(el=>el.dataset.widget));
    }
    fitOverview(grid);if(!cancel)persistDashboard();
    if(!cancel && d.edge && d.finalWidths){
      const rect=d.card.getBoundingClientRect();
      if(rect.top>innerHeight-60 || rect.bottom<60)d.card.scrollIntoView({block:"start",behavior:"instant"});
    }
    if(!d.edge)animateLayout(grid,before);
  }
  function cancelGesture(){if(drag)drop({pointerId:drag.id},true)}
  function escapeGesture(e){if(e.key==="Escape")cancelGesture()}
  grid.addEventListener("selectstart",e=>{if(drag)e.preventDefault()});
  grid.addEventListener("pointerdown",e=>{
    const card=e.target.closest(".watch-widget");
    const handle=e.target.closest(".widget-grip");
    if(drag||!card||!e.isPrimary||e.button!==0||(handle && e.pointerType==="touch")||(!handle && e.target.closest(controls)))return;
    const r=card.getBoundingClientRect(), touch=e.pointerType==="touch";
    if(!touch)e.preventDefault();
    grid.setAttribute("data-handling","");
    window.addEventListener("blur",cancelGesture);
    window.addEventListener("keydown",escapeGesture);
    const d=drag={id:e.pointerId,card,x:e.clientX,y:e.clientY,
      scroll:scrollY,edge:touch||handle?0:edge(r,e.clientX),touch,handle};
    if(touch && !handle)d.timer=setTimeout(()=>start(d),1000);
    else if(!handle)grid.setPointerCapture(d.id);
  });
  grid.addEventListener("pointermove",e=>{
    const d=drag;
    if(!d){
      const card=e.target.closest(".watch-widget");
      if(card && e.pointerType==="mouse")card.style.cursor=e.target.closest(controls)?"":edge(card.getBoundingClientRect(),e.clientX)?"ew-resize":"grab";
      return;
    }
    if(e.pointerId!==d.id)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.active){
      if(Math.hypot(dx,dy)<5)return;
      if(d.touch && !d.handle){drop(e,true);return}
      start(d);
    }
    if(d.edge){
      const start=d.original[d.rowIndex];
      const raw=Math.min(d.maximum,Math.max(d.minimum,start+d.edge*dx/d.step));
      const snap=Math.round(raw);
      const shown=Math.abs(raw-snap)*d.step<8?snap:raw;
      const widths=resizeRow(d.original,d.rowIndex,d.edge,shown,d.neighbourMin);
      widths.forEach((width,i)=>setCardSpan(d.row[i],width));
      d.finalWidths=resizeRow(d.original,d.rowIndex,d.edge,snap,d.neighbourMin);
    }else{
      d.clientX=e.clientX;d.clientY=e.clientY;
      moveCard(d);
      if(!d.frame)d.frame=requestAnimationFrame(()=>scrollAtEdge(d));
      return;
    }
    drawGuides(d);
  });
  grid.addEventListener("touchmove",e=>{if(drag?.touch && drag.active && e.cancelable)e.preventDefault()},{passive:false});
  grid.addEventListener("contextmenu",e=>{if(drag?.touch)e.preventDefault()});
  grid.addEventListener("pointerup",e=>drop(e,false));grid.addEventListener("pointercancel",e=>drop(e,true));
  grid.addEventListener("lostpointercapture",e=>{if(e.target===grid)drop(e,true)});
}
function dashboardHeading() {
  return `<header class="dashboard-head"><h1>Мой обзор</h1><div class="arr-actions"><button data-action="secondary" class="quiet customize" data-settings>${svgIcon("settings")}Управлять блоками</button></div></header>`;
}
const moveHandleIcon='<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><path d="M2.5 6h11m-11 4h11"/></svg>';
function orderSteps(title){
  return `<button data-action="text" type="button" data-order-step="-1" title="Выше" aria-label="Поднять блок «${title}»">↑</button><button data-action="text" type="button" data-order-step="1" title="Ниже" aria-label="Опустить блок «${title}»">↓</button>`;
}
function bindOrderList(list,status,onOrder,scroller=document.scrollingElement){
  function updateSteps(){
    for(const row of list.children){
      row.querySelector('[data-order-step="-1"]').disabled=!row.previousElementSibling;
      row.querySelector('[data-order-step="1"]').disabled=!row.nextElementSibling;
    }
  }
  function place(row,before){
    if(before===row||row.nextElementSibling===before)return;
    list.insertBefore(row,before);
    const keys=Array.from(list.children,el=>el.dataset.orderKey);
    onOrder(keys);updateSteps();
    status.textContent=marketSections[row.dataset.orderKey].title+" · "+(keys.indexOf(row.dataset.orderKey)+1)+" из "+keys.length;
  }
  updateSteps();
  list.onclick=e=>{
    const btn=e.target.closest("[data-order-step]");if(!btn||btn.disabled)return;
    const row=btn.closest("li");
    place(row,btn.dataset.orderStep==="-1"?row.previousElementSibling:row.nextElementSibling.nextElementSibling);
    (btn.disabled?row.querySelector("[data-order-step]:not(:disabled)"):btn).focus({preventScroll:true});
    row.scrollIntoView({block:"nearest"});
  };
  let gesture;
  function destination(g,y){
    const dy=y-g.start+scroller.scrollTop-g.scroll;
    g.index=rowAfterDrag(g.tops,g.home,g.index,dy);
    return g.others[g.index]||null;
  }
  function track(){
    const g=gesture;if(!g||!list.isConnected||!list.getClientRects().length)return;
    const bounds=scroller===document.scrollingElement?{top:0,bottom:innerHeight}:scroller.getBoundingClientRect();
    const edge=48;
    if(g.y<bounds.top+edge||g.y>bounds.bottom-edge)scroller.scrollTop+=g.y<bounds.top+edge?-8:8;
    const dy=g.y-g.start+scroller.scrollTop-g.scroll;
    g.row.style.translate="0 "+dy+"px";
    const before=destination(g,g.y);
    if(before!==g.before){
      list.querySelector("[data-insert]")?.removeAttribute("data-insert");
      const marker=before||list.lastElementChild;
      if(before!==g.row.nextElementSibling)marker.dataset.insert=before?"before":"after";
      g.before=before;
    }
    g.frame=requestAnimationFrame(track);
  }
  for(const handle of list.querySelectorAll(".order-handle")){
    handle.addEventListener("touchstart",e=>e.preventDefault(),{passive:false});
  }
  list.onpointerdown=e=>{
    const handle=e.target.closest(".order-handle");if(!handle||gesture||!e.isPrimary||e.button!==0)return;
    e.preventDefault();const row=handle.closest("li");
    const items=[...list.children],home=items.indexOf(row);
    gesture={id:e.pointerId,row,start:e.clientY,y:e.clientY,scroll:scroller.scrollTop,before:row.nextElementSibling,
      home,index:home,tops:items.map(el=>el.offsetTop),others:items.filter(el=>el!==row)};
    list.setPointerCapture(e.pointerId);row.classList.add("in-hand");
  };
  list.onpointermove=e=>{
    if(gesture?.id!==e.pointerId)return;
    gesture.y=e.clientY;
    if(!gesture.frame && Math.abs(gesture.y-gesture.start)>3)gesture.frame=requestAnimationFrame(track);
  };
  function finish(e,save){
    if(gesture?.id!==e.pointerId)return;
    const g=gesture;gesture=null;cancelAnimationFrame(g.frame);
    g.row.classList.remove("in-hand");g.row.style.removeProperty("translate");
    list.querySelector("[data-insert]")?.removeAttribute("data-insert");
    if(list.hasPointerCapture(g.id))list.releasePointerCapture(g.id);
    if(save && Math.abs(e.clientY-g.start+scroller.scrollTop-g.scroll)>3)place(g.row,destination(g,e.clientY));
  }
  list.onpointerup=e=>finish(e,true);
  list.onpointercancel=list.onlostpointercapture=e=>finish(e,false);
}
main.addEventListener("click",e=>{if(e.target.closest(".widget-grip"))settings()});
function watchRow(w,id,attr,title,subtitle,thumb,price,note="") {
  const canChart=canShowWidgetChart(w,id);
  const open=canChart && w.chart===id;
  const plot=open && widgetPlot(w,id);
  const action=(open?"Скрыть график":"Показать график")+" · "+title;
  return `<div class="overview-item" data-quote-id="${esc(id)}" data-open="${!!open}"><div class="overview-line">
    <button class="overview-quote" ${attr}><span class="overview-name"><span class="overview-icon">${thumb}</span><span><b data-link-label>${display(title)}</b><small>${display(subtitle)}</small></span></span>
    <span class="overview-price"><b class="readout">${price}</b><small class="chart-caption">${note}</small></span></button>
    ${canChart?`<button data-action="text" class="row-chart-toggle" type="button" data-toggle-chart="${w.key}" data-chart-id="${esc(id)}" aria-label="${esc(action)}" title="${esc(action)}" aria-expanded="${!!open}"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="${open?"M5 12l5-5 5 5":"M2 14l5-5 4 2.5 7-7"}"/></svg></button>`:""}</div>
    ${open?`<div class="watch-chart inline-chart" id="${plot.host}"></div>`:""}</div>`;
}
function marketWatchRows(w) {
  const t = listType[w.key];
  return w.ids.map(id => {
    const x = getAsset(t,id);
    if (!x) return "";
    const symbol = x.ticker || x.symbol || x.code;
    const source=w.chart===id && t==="fx" && histories[t+":"+id]?" · Курс ЦБ":"";
    return watchRow(w,id,`data-asset="${esc(t+":"+id)}"`,getName(t,x),(symbol === getName(t,x) ? "" : symbol)+source,tokenFor(t,x),getValue(t,x),change(dailyPercent(t,x)));
  }).join("");
}
function bankWatchRows(w) {
  return w.ids.map(bank => {
    const d = deposits.items.filter(d => d.bank === bank && finite(d.rate) && (!d.currency || d.currency === "RUB")).sort((a,b) => b.rate - a.rate)[0];
    return d ? watchRow(w,bank,`data-deposit="${esc(d.id)}"`,bank,d.name,brandSign("bank",bank,bank[0]),fmt(d.rate)+"%",display(termText(d.termText))) : "";
  }).join("");
}
function realtyWatchRows(w) {
  return w.ids.map(city => {
    const listings = realty.items.filter(x => x.city === city);
    return `<div class="city-watch"><strong>${display(city)}</strong><div>${listings.slice(0,3).map(x =>
      watchRow(w,String(x.id),`data-realty="${esc(x.id)}"`,propertyName(x),x.address,propertyPhoto(x),money(x.price))).join("")}</div></div>`;
  }).join("");
}
const widgetHref = key => key === "rate" ? "deposits" : key;
function widgetPlot(w,id){
  const suffix=w.key+"-"+availableCharts(w).indexOf(id);
  return {id,widget:w,key:(listType[w.key]||w.key)+":"+id,scope:"dash-"+suffix,host:"plot-"+suffix,period:w.periods[id]||w.period};
}
function widgetPlots(w){return w.visible && w.chart && canShowWidgetChart(w,w.chart)?[widgetPlot(w,w.chart)]:[]}
function setWidgetChart(w,id){
  if(id && !w.chart)w.openSpan=w.openWidth=0;
  w.chart=id;
}
function chartChoices(w){
  const t=listType[w.key];
  return availableCharts(w).map(id=>[id,t?getName(t,getAsset(t,id)):w.key==="realty"?propertyName(realty.items.find(x=>String(x.id)===id)):w.key==="rate"?"Ключевая ставка":id]);
}
function paintWidgetChart(w,plot) {
  const host=document.getElementById(plot.host);
  if(!host)return;
  const h=historyFor(plot.key);
  if(h){drawChart(host,h,plot.period,plot.scope);return}
  if(listType[w.key]){
    host.innerHTML='<p class="empty">Загружаем график…</p>';
    Promise.all([
      ensureHistory(plot.key),
      w.key==="crypto" && state.cryptoUnit!=="USD" ? ensureHistory("fx:USD") : Promise.resolve(),
    ]).then(() => {
      if (!host.isConnected) return;
      const loaded = historyFor(plot.key);
      if (loaded) drawChart(host, loaded, plot.period, plot.scope);
      else host.innerHTML='<p class="empty">История пока недоступна</p>';
    });
    return;
  }
  if(w.key==="deposits"){
    const offers=deposits.items.filter(d=>d.bank===plot.id && finite(d.rate) && (!d.currency || d.currency==="RUB")).sort((a,b)=>b.rate-a.rate);
    const max=offers[0]?.rate || 1;
    host.innerHTML=`<div class="bank-bars">${offers.map(d=>`<a href="#/deposits/${encodeURIComponent(d.id)}"><span data-link-label>${display(d.name)}</span><b>${fmt(d.rate)}%</b><i style="width:${Math.max(0,d.rate/max*100)}%"></i></a>`).join("") || "<small>Ставки пока недоступны</small>"}</div>`;
  }else if(w.key==="realty"){
    const x=realty.items.find(row=>String(row.id)===plot.id);
    host.innerHTML=x ? propertyPriceChart(x) : "";
  }
}
function dashboardWidget(w,widgets=dashboard) {
  const def = marketSections[w.key], isMarket = !!listType[w.key];
  const rows = isMarket ? marketWatchRows(w) : w.key === "deposits" ? bankWatchRows(w) : w.key === "realty" ? realtyWatchRows(w) :
    watchRow(w,"rate","data-key-rate","Ставка ЦБ","На "+decimalDate(deposits.keyRate.meta.updated,true),"₽",fmt(deposits.keyRate.value)+"%");
  const open=widgetPlots(w).length>0;
  return `<section class="watch-widget" data-span="${w.span||0}" data-open-span="${w.openSpan||0}" data-columns="${w.columns||0}" data-width="${w.width||0}" data-open-width="${w.openWidth||0}" data-chart-open="${open}" data-size="inline" data-widget="${w.key}">
    <header class="overview-heading"><div><h2><a href="${link(widgetHref(w.key))}" aria-label="${w.key==="rate"?"Ключевая ставка · перейти к вкладам":def.title}">${def.title}</a></h2><p>${def.subject}</p></div>
    <div class="overview-actions"><button data-action="text" class="widget-grip" type="button" title="Управлять блоками" aria-label="Управлять блоками · ${def.title}">${moveHandleIcon}</button></div></header>
    <div class="overview-items">${rows || `<button data-action="secondary" class="add-choices" data-settings="${w.key}">Выбрать ${choiceNoun(w.key)}</button>`}</div></section>`;
}
function home() {
  const active = dashboard.filter(w => w.visible);
  return dashboardHeading() + (active.length ? `<div class="widget-grid">${active.map(w=>dashboardWidget(w,active)).join("")}</div>` :
    '<div class="empty-overview"><h2>Что будем отслеживать?</h2><p>Выберите разделы для своего обзора.</p><button data-action="primary" class="btn" data-settings>Добавить блоки</button></div>');
}
function refreshDashboard() {
  const before=widgetRects(main.querySelector(".widget-grid"));
  main.innerHTML = home();
  renderDashboardCharts();
  animateLayout(main.querySelector(".widget-grid"),before,true);
  syncSegments(true);
}
function renderDashboardCharts(widgets=dashboard) { const grid=main.querySelector(".widget-grid"); if(grid){grid.dataset.packed="";fitOverview(grid);bindWidgetGestures(grid,widgets)}
  for (const w of widgets) {
    for (const plot of widgetPlots(w)) paintWidgetChart(w,plot);
  }
}
function saveDashboardPeriod(scope, period) {
  for (const w of dashboard) {
    const plot = widgetPlots(w).find(p => p.scope === scope);
    if (!plot) continue;
    plot.widget.periods[plot.id] = period;
    persistDashboard();
    return {w,plot};
  }
}
function setDashboardPeriod(scope,period) {
  const selected = saveDashboardPeriod(scope,period);
  if (selected) drawChart(document.getElementById(selected.plot.host),historyFor(selected.plot.key),period,scope);
}
function choiceNoun(key) {
  return ({deposits:"банки",realty:"города",fx:"валюты",stocks:"акции",metals:"металлы",crypto:"монеты"})[key];
}
let editedWidget="";
singleColumnOverview.addEventListener("change",event=>{
  const fieldset=dialog.querySelector("[data-width-setting]");
  if(fieldset)fieldset.disabled=event.matches;
});
function widgetEditor(w){
  const def=marketSections[w.key],pairs=catalogs[w.key],charts=availableCharts(w);
  const title=w.key==="deposits"?"Банки":w.key==="realty"?"Города":"Активы";
  const choices=pairs.map(([id,name])=>`<label class="manager-option"><input type="checkbox" data-choice-id="${esc(id)}" ${w.ids.includes(id)?"checked":""}><span>${esc(name)}</span></label>`).join("");
  const grid=main.querySelector(".widget-grid");
  const base=w.span||(w.width && grid?bestSpan(grid,w.width):w.columns*3||4);
  const widthOptions=[...new Set([...spans,base])].sort((a,b)=>a-b);
  const widths=widthOptions.map(n=>`<button type="button" data-manager-width="${n}" aria-pressed="${n===base}"><i aria-hidden="true"><i style="width:${n/12*100}%"></i></i>${n===12?"Вся":spanNames[spans.indexOf(n)]||n+"/12"}</button>`).join("");
  const active=draft.filter(item=>item.visible),pos=active.indexOf(w);
  return `<section class="manager-editor" data-editor="${w.key}"><button data-action="text" type="button" class="manager-back" data-manager-back>‹ Все блоки</button>
    <header><span class="manager-symbol">${svgIcon(w.key)}</span><div><h3>${def.title}</h3><small>${def.subject}</small></div></header>
    ${pairs.length?`<fieldset><legend>${title}</legend>${pairs.length>8?'<input class="manager-query" type="search" aria-label="Поиск по списку" placeholder="Поиск по списку">':""}<div class="manager-options">${choices}</div><small data-no-choices hidden>Ничего не найдено</small></fieldset>`:""}
    <fieldset data-width-setting ${singleColumnOverview.matches?"disabled":""}><legend>Ширина блока</legend><div class="manager-widths">${widths}</div><p class="manager-width-note">На телефоне блок занимает всю ширину.</p></fieldset>
    ${charts.length?`<label class="field">График в блоке<select data-manager-chart><div class="picker-options">${options([["","Свёрнут"],...chartChoices(w)],w.chart)}</div></select></label>`:""}
    <div class="manager-order"><button data-action="text" data-shift="-1" ${pos===0?"disabled":""}>↑ Выше</button><button data-action="text" data-shift="1" ${pos===active.length-1?"disabled":""}>↓ Ниже</button><button data-action="text" data-hide-widget>Убрать из обзора</button></div>
    </section>`;
}
function managerList(){
  const selected=draft.find(w=>w.visible && w.key===editedWidget);
  if(selected)return `<div class="manager-shell">${widgetEditor(selected)}</div>`;
  const visible=draft.filter(w=>w.visible),hidden=draft.filter(w=>!w.visible);
  const actionIcon=add=>`<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="${add?"M10 4v12M4 10h12":"M5 5l10 10M15 5L5 15"}"/></svg>`;
  function row(w){
    const def=marketSections[w.key],title=esc(def.title);
    const summary=w.visible && catalogs[w.key].filter(([id])=>w.ids.includes(id)).map(([,name])=>name).join(" · ");
    const copy=`<span class="manager-copy"><b>${title}</b><small>${esc(summary||def.subject)}</small></span>`;
    if(!w.visible)return `<li class="manager-row"><button data-action="secondary" type="button" class="manager-pick" data-manager-pick="${w.key}" aria-label="Добавить блок «${title}»"><span class="manager-symbol">${svgIcon(w.key)}</span>${copy}<span class="manager-plus">${actionIcon(true)}</span></button></li>`;
    return `<li class="manager-row" data-order-key="${w.key}">
      <span class="order-handle" title="Перетащить блок" aria-hidden="true">${moveHandleIcon}</span>
      <button type="button" class="manager-select" data-manager-select="${w.key}" aria-label="Настроить блок «${title}»">${copy}</button>
      ${orderSteps(title)}
      <button data-action="text" type="button" data-manager-remove="${w.key}" title="Убрать из обзора" aria-label="Убрать блок «${title}»">${actionIcon(false)}</button></li>`;
  }
  return `<div class="manager-shell"><div class="manager-gallery"><section><div class="manager-section-head"><h3 id="manager-active-title">В обзоре <small>${visible.length}</small></h3>${visible.length>1?'<button data-action="text" type="button" class="manager-sort-mode" aria-controls="manager-active-order" aria-pressed="false">Изменить порядок</button>':""}</div>
    <ol class="manager-tiles" id="manager-active-order" data-manager-order aria-labelledby="manager-active-title">${visible.map(row).join("")}</ol>${visible.length?"":"<p>Выберите блок ниже, чтобы добавить его в обзор.</p>"}</section>
    ${hidden.length?`<section class="manager-available"><h3 id="manager-available-title">Можно добавить <small>${hidden.length}</small></h3><ul class="manager-tiles" aria-labelledby="manager-available-title">${hidden.map(row).join("")}</ul></section>`:""}<span class="sr-only" role="status"></span></div></div>`;
}
function bindManagerOrder(){
  const list=bodyPanel.querySelector("[data-manager-order]");
  if(!list)return;
  const gallery=list.closest(".manager-gallery"),sortButton=gallery.querySelector(".manager-sort-mode");
  if(sortButton)sortButton.onclick=()=>{
    const sorting=gallery.toggleAttribute("data-sorting");
    sortButton.setAttribute("aria-pressed",String(sorting));
    sortButton.dataset.action = sorting ? "secondary" : "text";
    sortButton.textContent=sorting?"Готово":"Изменить порядок";
  };
  bindOrderList(list,gallery.querySelector("[role=status]"),keys=>applyVisibleOrder(draft,keys),bodyPanel);
}
function settings(openKey){
  draft=structuredClone(dashboard);editedWidget=openKey;
  showPanel("Управлять блоками",`<div class="pref-list">${managerList()}</div><div class="pref-actions"><button data-action="text" class="quiet" data-close>Отмена</button><button data-action="primary" class="btn" data-save-dashboard>Сохранить</button></div>`);
  dockPanelActions(".pref-actions");
  bindManagerOrder();
}
function updateEditor(key,focusSelector){
  const list=$(".pref-list");if(!list)return;
  const same=editedWidget===key,y=same?bodyPanel.scrollTop:0;
  const query=same?list.querySelector(".manager-query")?.value:"",scroll=same?list.querySelector(".manager-options")?.scrollTop:0;
  editedWidget=key;list.innerHTML=managerList();bindManagerOrder();
  const search=list.querySelector(".manager-query");
  if(search && query){search.value=query;search.dispatchEvent(new Event("input",{bubbles:true}))}
  const choices=list.querySelector(".manager-options");if(choices)choices.scrollTop=scroll||0;
  bodyPanel.scrollTop=y;
  const next=(focusSelector && list.querySelector(focusSelector))||list.querySelector("[data-manager-back],[data-manager-select],[data-manager-pick]");
  next?.focus({preventScroll:true});
}
document.addEventListener("input",e=>{
  if(!e.target.matches(".manager-query"))return;
  const group=e.target.closest("fieldset"),query=e.target.value.trim().toLocaleLowerCase("ru");
  let matches=0;
  for(const label of group.querySelectorAll(".manager-option")){
    label.hidden=!label.textContent.toLocaleLowerCase("ru").includes(query);
    if(!label.hidden)matches++;
  }
  group.querySelector("[data-no-choices]").hidden=matches>0;
});
document.addEventListener("click",e=>{
  const btn=e.target.closest("[data-manager-select],[data-manager-back],[data-manager-remove],[data-manager-pick],[data-hide-widget],[data-manager-width]");if(!btn||!draft)return;
  if(btn.hasAttribute("data-manager-back")){updateEditor("",`[data-manager-select="${editedWidget}"]`);return}
  if(btn.hasAttribute("data-manager-select")){updateEditor(btn.dataset.managerSelect);return}
  const w=draft.find(item=>item.key===(btn.dataset.managerPick||btn.dataset.managerRemove||editedWidget));
  if(btn.hasAttribute("data-manager-width")){
    if(singleColumnOverview.matches)return;
    w.span=Number(btn.dataset.managerWidth);w.openSpan=w.openWidth=0;
    updateEditor(w.key,`[data-manager-width="${w.span}"]`);return;
  }
  w.visible=btn.hasAttribute("data-manager-pick");
  if(w.visible){draft.splice(draft.indexOf(w),1);draft.push(w)}else w.chart="";
  updateEditor("",w.visible?`[data-manager-select="${w.key}"]`:`[data-manager-pick="${w.key}"]`);
});
document.addEventListener("click", e => {
  const button = e.target.closest("button");
  if (!button) return;
  if(button.hasAttribute("data-toggle-chart")){
    const w=dashboard.find(item=>item.key===button.dataset.toggleChart);
    if(!w)return;
    const id=button.dataset.chartId,previous=w.chart,open=previous!==id;
    if(!canShowWidgetChart(w,id))return;
    const grid=button.closest(".widget-grid"),card=button.closest(".watch-widget"),before=widgetRects(grid);
    const quotes=reduced()?null:quotePositions(card);
    setWidgetChart(w,open?id:"");
    const template=document.createElement("template");
    template.innerHTML=dashboardWidget(w);
    const toggle=template.content.querySelector(`[data-chart-id="${CSS.escape(id)}"]`);
    if(previous && open){
      const selector=`[data-chart-id="${CSS.escape(previous)}"]`;
      card.querySelector(selector).closest(".overview-item").replaceWith(template.content.querySelector(selector).closest(".overview-item"));
    }
    button.closest(".overview-item").replaceWith(toggle.closest(".overview-item"));
    card.dataset.chartOpen=String(!!w.chart);
    card.dataset.openSpan=w.openSpan||0;
    fitOverview(grid);
    if(open)paintWidgetChart(w,widgetPlot(w,id));
    animateQuotes(card,quotes);
    animateLayout(grid,before,true);persistDashboard();
    toggle.focus({preventScroll:true});return;
  }
  if (button.hasAttribute("data-follow")) {
    const key = button.dataset.follow, id = button.dataset.followId;
    const w = dashboard.find(item => item.key === key);
    if (!w || !catalogs[key].some(([value]) => value === id)) return;
    if (w.visible && w.ids.includes(id)) {
      w.ids = w.ids.filter(value => value !== id);
    } else {
      w.ids = w.visible ? unique([...w.ids,id]) : [id];
      w.visible = true;
    }
    normalizeWidget(w); persistDashboard();
    const parent = button.parentElement;
    button.outerHTML = followControl(key,id,button.hasAttribute("data-main-follow"));
    parent.querySelector("[data-follow]").focus({preventScroll:true});
    if (page === "home") { refreshDashboard(); trigger = main.querySelector("[data-settings]"); }
    return;
  }
  if (button.hasAttribute("data-save-dashboard")) {
    dashboard = draft; draft = null; persistDashboard(); refreshDashboard();
    trigger = (editedWidget && main.querySelector(`[data-settings="${editedWidget}"]`)) || main.querySelector("[data-settings]"); closeSheet(); return;
  }
  const group = button.closest("[data-editor]");
  if (!group || !draft) return;
  const index = draft.findIndex(w => w.key === group.dataset.editor), w = draft[index];
  if (button.hasAttribute("data-remove-id")) {
    w.ids = w.ids.filter(id => id !== button.dataset.removeId); normalizeWidget(w); updateEditor(w.key,"[data-add-id]");
  } else if (button.hasAttribute("data-shift")) {
    const visible=draft.filter(item=>item.visible);
    const next=draft.indexOf(visible[visible.indexOf(w)+Number(button.dataset.shift)]);
    if (next < 0 || next >= draft.length) return;
    [draft[index],draft[next]] = [draft[next],draft[index]];
    updateEditor(w.key,`[data-shift="${button.dataset.shift}"]:not(:disabled)`);
    $(`[data-editor="${w.key}"]`).scrollIntoView({block:"nearest"});
  }
});
document.addEventListener("change", e => {
  const el = e.target;
  const group = el.closest("[data-editor]");
  if (!group || !draft) return;
  const w = draft.find(w => w.key === group.dataset.editor);
  if(el.matches("[data-choice-id]")){
    w.ids=el.checked?unique([...w.ids,el.dataset.choiceId]):w.ids.filter(id=>id!==el.dataset.choiceId);
    normalizeWidget(w);
    updateEditor(w.key,`[data-choice-id="${CSS.escape(el.dataset.choiceId)}"]`);return;
  }
  if(el.matches("[data-manager-chart]"))setWidgetChart(w,el.value);
});

function depositDetail(id) {
  const d = deposits.items.find(item => String(item.id) === id);
  if (!d) { main.innerHTML = '<h1>Вклад не найден</h1><a data-action="primary" class="quiet" href="#/deposits">Все вклады</a>'; return; }
  const knownTerm = !!(d.termText || d.termDays);
  const available = Array.from({length:120}, (_,i) => i + 1).filter(n => !knownTerm || fitsTerm(d,n));
  const duration = available.includes(state.months) ? state.months : available[0];
  const startingAmount = Math.min(d.max ?? Infinity, Math.max(d.min ?? 1,state.amount));
  const fixed = available.length === 1;
  const facts = [finite(d.min) && line("Минимальная сумма",money(d.min)),finite(d.max) && line("Максимальная сумма",money(d.max)),d.note && `<p>${display(d.note)}</p>`].filter(Boolean).join("");
  const termInput = fixed ? `<strong class="fixed-term">${monthsText(duration)}</strong>` :
    `<select id="offer-duration"><div class="picker-options">${options(available.map(n => [String(n),monthsText(n)]),String(duration))}</div></select>`;
  const calc = available.length && finite(d.rate) ? `<section class="offer-calc"><h3>Калькулятор вклада</h3><div class="offer-inputs"><label class="field">Сумма вклада, ₽<input id="offer-principal" type="number" inputmode="decimal" min="${d.min || 1}" max="${d.max ?? 1000000000000}" step="any" value="${startingAmount}"></label>${fixed ? `<div class="field">Срок${termInput}</div>` : `<label class="field">Срок расчёта${termInput}</label>`}</div><p class="calc-error" hidden></p><div class="offer-results" aria-live="polite" aria-atomic="true"><div><span>Доход до налога</span><strong id="offer-interest"></strong></div><div><span>Сумма с процентами</span><b id="offer-total"></b></div></div><small>Расчёт по указанной ставке без капитализации.</small></section>` : "";
  const identity=brandSign("bank",d.bank,d.bank[0])+`<span>${display(d.bank)}</span>`;
  const summary=`<section class="instrument-panel deposit-summary"><h2>Условия вклада</h2><dl class="instrument-facts"><div><dt>Годовая ставка</dt><dd class="deposit-headline">${fmt(d.rate)}%</dd></div>${detailFact("Срок",d.termText?termText(d.termText):"Уточняется")}</dl>${facts}<div class="instrument-links">${srcLink(d.url,"Перейти на сайт банка","primary")}</div><small>Ставка на ${decimalDate(metadata.deposits.updated,true)}</small></section>`;
  main.innerHTML=detailFrame("deposits",d.name,identity,followControl("deposits",d.bank,!safeUrl(d.url)),summary+calc);
  if (!calc) return;
  const principal = $("#offer-principal"), months = $("#offer-duration"), interest = $("#offer-interest"), total = $("#offer-total"), error = $(".calc-error");
  let frame = 0, lastAmount;
  function calculate(animate) {
    cancelAnimationFrame(frame);
    const amount = principal.valueAsNumber;
    const valid = Number.isFinite(amount) && principal.validity.valid;
    principal.setAttribute("aria-invalid",String(!valid)); error.hidden = valid;
    if (!valid) {
      error.textContent = principal.validity.rangeUnderflow ? `Минимальная сумма — ${money(Number(principal.min))}.`
        : principal.validity.rangeOverflow ? `Введите сумму до ${money(Number(principal.max))}.` : "Введите сумму вклада.";
      interest.textContent = total.textContent = "—"; lastAmount = undefined; return;
    }
    const result = amount * d.rate / 100 * (months ? Number(months.value) : duration) / 12;
    const initial = lastAmount ?? result;
    function show(value) {
      lastAmount = value;
      interest.textContent = "+"+money(value);
    }
    total.textContent = money(amount+result);
    if (!animate || reduced() || result === initial) return show(result);
    const start = performance.now();
    function tick(now) {
      if (!interest.isConnected) return;
      const p = Math.min(1, Math.max(0,(now-start)/200));
      show(p===1 ? result : initial + (result-initial)*(1-(1-p)**3));
      if (p<1) frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  principal.addEventListener("input",() => calculate(true));
  months?.addEventListener("change",() => calculate(true));
  calculate(false);
}

/* ------------------------------------------------------------------ live API & analytics */
function clientSource() {
  try {
    if ((document.referrer || "").startsWith("android-app://")) return "app";
    if (new URLSearchParams(location.search).get("src") === "app") return "app";
    if (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone) return "app";
  } catch {}
  return "browser";
}

function trackVisit() {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const key = `monetka:visit:${day}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    let uid = localStorage.getItem("monetka:uid");
    if (!uid) {
      uid = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("monetka:uid", uid);
    }
    const body = JSON.stringify({ source: clientSource(), uid });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/visit", new Blob([body], { type: "application/json" }));
      return;
    }
    fetch("/api/visit", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
  } catch {}
}

function trackClick(key, title) {
  const body = JSON.stringify({ key, title: String(title || "").slice(0, 80) });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/click", new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {}
  fetch("/api/click", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } }).catch(() => {});
}

document.addEventListener("click", (e) => {
  const linkEl = e.target.closest('a[target="_blank"][href^="http"]');
  if (!linkEl) return;
  const href = linkEl.getAttribute("href") || "";
  if (page === "crypto" || href.includes("bybit.com")) {
    trackClick(`crypto:${state.asset || "link"}`, document.querySelector("h1")?.textContent || "Криптовалюта");
  } else if (page === "stocks") {
    trackClick(`stocks:${state.asset || "link"}`, `${document.querySelector("h1")?.textContent || "Акция"} · ${linkEl.textContent.trim()}`);
  } else if (page === "deposits") {
    trackClick(`deposits:${location.hash.split("/")[2] || "link"}`, document.querySelector("h1")?.textContent || "Вклад");
  } else if (page === "realty") {
    trackClick(`realty:${location.hash.split("/")[2] || "link"}`, document.querySelector("h1")?.textContent || "Недвижимость");
  }
});

function parseCardTerms(item) {
  const terms = Array.isArray(item.terms) ? item.terms : [];
  const findTerm = (re) => terms.find((t) => re.test(String(t.label || "")))?.value || "";
  const fee = findTerm(/обслуж|тариф|стоимость/i);
  const reward = findTerm(/к[эе]шб[эе]к|бонус/i) || item.benefit || "";
  const grace = findTerm(/льгот|без процент|рассрочк/i);
  const limit = findTerm(/лимит/i);
  const apr = findTerm(/ставк|процент/i);
  let monthlyFee = null;
  if (fee) {
    const m = fee.replace(/[\s\u00a0\u202f]/g, "").match(/\d+(?:[,.]\d+)?/);
    if (m) {
      monthlyFee = Number(m[0].replace(",", "."));
      if (/год/i.test(fee)) monthlyFee /= 12;
    }
  }
  return { ...item, key: item.id, fee, reward, grace, limit, apr, monthlyFee };
}

async function fetchJson(url, timeout = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function safeReRender() {
  const active = document.activeElement;
  const typing = active && ["INPUT", "SELECT", "TEXTAREA"].includes(active.tagName) && active.closest("#main");
  if (!typing && !dialog.open) renderRoute(true);
}

async function refreshLiveData(marketOnly = false) {
  const tasks = [
    fetchJson("/api/market", 30000).then((data) => {
      if (data.fx) { market.fx = data.fx; byType.fx = data.fx.items || []; metadata.market.updated.fx = data.fx.meta?.updated || data.serverTime || ""; }
      if (data.crypto) { market.crypto = data.crypto; byType.crypto = data.crypto.items || []; metadata.market.updated.crypto = data.crypto.meta?.updated || data.serverTime || ""; }
      if (data.metals) {
        market.metals = data.metals;
        for (const m of data.metals.items || []) {
          if (finite(m.price) && !finite(m.ozRub)) m.ozRub = Number(m.price) * 31.1034768;
        }
        byType.metal = data.metals.items || [];
        metadata.market.updated.metals = data.metals.meta?.updated || data.serverTime || "";
      }
      if (data.stocks) { market.stocks = data.stocks; byType.stock = data.stocks.items || []; metadata.market.updated.stocks = data.stocks.meta?.updated || data.serverTime || ""; }
      if (data.bonds) { market.bonds = data.bonds; byType.bond = data.bonds.items || []; }
      if (data.keyRate) {
        market.keyRate = data.keyRate;
        if (!deposits.keyRate?.value) deposits.keyRate = data.keyRate;
      }
      loadedState.market = true;
      rebuildCatalogs();
      dashboard = loadDashboard();
      safeReRender();
    }).catch(() => {}),
  ];
  if (!marketOnly) {
    tasks.push(
      fetchJson("/api/deposits", 60000).then((data) => {
        deposits.items = data.items || [];
        if (data.keyRate) deposits.keyRate = data.keyRate;
        deposits.meta = data.meta || {};
        metadata.deposits.updated = data.meta?.updated || data.serverTime || "";
        loadedState.deposits = true;
        rebuildCatalogs();
        dashboard = loadDashboard();
        safeReRender();
      }).catch(() => {}),
      fetchJson("/api/cards", 30000).then((data) => {
        const items = (data.items || []).map(parseCardTerms);
        cardCatalog = items.filter((c) => c.type !== "business");
        businessAccounts = items.filter((c) => c.type === "business");
        cardsMeta.note = data.note || "";
        cardsMeta.updated = data.meta?.updated || data.serverTime || "";
        loadedState.cards = true;
        safeReRender();
      }).catch(() => {}),
      fetchJson("/api/texts", 20000).then((data) => {
        textsData.items = data.items || {};
      }).catch(() => {}),
      fetchJson("/api/realty", 45000).then((data) => {
        realty.items = data.items || [];
        realty.stats = data.stats || { moscow: null, russia: null };
        realty.sources = data.sources || [];
        realty.meta = data.meta || {};
        metadata.realty.updated = data.meta?.updated || data.serverTime || "";
        loadedState.realty = true;
        rebuildPublications();
        rebuildCatalogs();
        dashboard = loadDashboard();
        safeReRender();
      }).catch(() => {}),
    );
  }
  await Promise.all(tasks);
}

renderRoute(true);
installSelectFallback();
trackVisit();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
refreshLiveData(false);
setInterval(() => {
  if (!document.hidden) refreshLiveData(true);
}, 300000);
