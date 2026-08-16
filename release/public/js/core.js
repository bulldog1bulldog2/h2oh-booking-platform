const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const state = {
  yachts: [],
  experiences: [],
  addons: [],
  packages: [],
  bookings: [],
  quotes: [],
  tasks: [],
  leads: [],
  rules: [],
  holidays: [],
  payments: [],
  editing: null,
  quoteDiscountCode: null,
  type: null,
};
const statuses = [
  ["inquiry", "Inquiry"],
  ["quote_sent", "Quote sent"],
  ["awaiting_deposit", "Awaiting deposit"],
  ["deposit_paid", "Deposit paid"],
  ["confirmed", "Confirmed"],
  ["waivers_pending", "Waivers pending"],
  ["ready_to_sail", "Ready to sail"],
  ["completed", "Completed"],
  ["cancelled", "Cancelled"],
  ["refunded", "Refunded"],
  ["rescheduled", "Rescheduled"],
  ["no_show", "No show"],
];
const leadStatuses = [
  ["new", "New inquiry"],
  ["contacted", "Contacted"],
  ["qualified", "Qualified"],
  ["quote_sent", "Quote sent"],
  ["follow_up", "Follow-up"],
  ["deposit_pending", "Deposit pending"],
  ["won", "Won"],
  ["lost", "Lost"],
];
const api = async (url, options = {}) => {
  const r = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Request failed.");
  return d;
};
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>'"]/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[
        c
      ],
  );
const money = (v) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    Number(v || 0),
  );
const cap = (v) =>
  String(v || "")
    .replaceAll("_", " ")
    .replace(/^./, (c) => c.toUpperCase());
const dt = (v) =>
  v
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(v))
    : "—";
const dateOnly = (v) =>
  v
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(
        new Date(`${String(v).slice(0, 10)}T12:00:00`),
      )
    : "—";
const table = (heads, rows, items, type) =>
  `<table><thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr data-type="${type}" data-id="${items[i].id}">${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
