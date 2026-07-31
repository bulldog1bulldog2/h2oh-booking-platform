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
async function boot() {
  const s = await api("/api/session");
  showAuth(s.loggedIn);
  if (s.loggedIn) await loadAll();
}
function showAuth(v) {
  $("#login").classList.toggle("hidden", v);
  $("#app").classList.toggle("hidden", !v);
  $("#logout").classList.toggle("hidden", !v);
}
function go(view) {
  $$(".nav").forEach((n) =>
    n.classList.toggle("active", n.dataset.view === view),
  );
  $$(".view").forEach((v) => v.classList.toggle("hidden", v.id !== view));
}
$("#loginForm").onsubmit = async (e) => {
  e.preventDefault();
  try {
    await api("/api/login", {
      method: "POST",
      body: JSON.stringify(Object.fromEntries(new FormData(e.target))),
    });
    showAuth(true);
    await loadAll();
  } catch (x) {
    $("#loginError").textContent = x.message;
  }
};
$("#logout").onclick = async () => {
  await api("/api/logout", { method: "POST" });
  showAuth(false);
};
$$(".nav").forEach((b) => (b.onclick = () => go(b.dataset.view)));
$$("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
async function loadAll() {
  await Promise.all([
    loadDashboard(),
    loadYachts(),
    loadExperiences(),
    loadAddons(),
    loadPackages(),
    loadBookings(),
    loadQuotes(),
    loadTasks(),
    loadLeads(),
    loadAdmin(),
  ]);
  bindRows();
}
async function loadDashboard() {
  const d = await api("/api/dashboard");
  $("#metrics").innerHTML = [
    ["Revenue this month", money(d.bookings.revenue_month)],
    ["Today’s charters", d.bookings.today],
    ["Open leads", d.leads.open],
    ["Tasks due today", d.tasks.due_today],
    ["Overdue follow-ups", d.tasks.overdue],
  ]
    .map(
      (x) =>
        `<article class="metric"><span>${x[1]}</span><p>${x[0]}</p></article>`,
    )
    .join("");
  $("#todayCount").textContent = d.todayCharters.length;
  $("#todayCharters").innerHTML = d.todayCharters.length
    ? d.todayCharters
        .map(
          (x) =>
            `<div class="scheduleItem"><div class="scheduleMain"><strong>${dt(x.departure_at)}</strong><span class="muted">${esc(x.experience_name)} · ${esc(x.customer_name)}</span></div><span>${esc(x.yacht_name)}</span></div>`,
        )
        .join("")
    : '<p class="muted">No charters scheduled today.</p>';
  const labels = Object.fromEntries(leadStatuses);
  $("#pipeline").innerHTML = d.pipeline.length
    ? d.pipeline
        .map(
          (x) =>
            `<div class="pipelineRow"><span>${esc(labels[x.status] || cap(x.status))}</span><strong>${x.count} · ${money(x.value)}</strong></div>`,
        )
        .join("")
    : '<p class="muted">No leads in the pipeline yet.</p>';
  const attention = state.tasks.filter((t) => t.status === "open").slice(0, 6);
  $("#dashboardTasks").innerHTML = attention.length
    ? attention
        .map(
          (t) =>
            `<div class="taskItem"><div class="taskMain"><strong>${esc(t.title)}</strong><span class="muted">${esc(t.customer_name || "General")} · ${esc(t.assigned_to)}</span></div><span class="${new Date(t.due_at) < new Date() ? "overdue" : ""}">${dt(t.due_at)}</span></div>`,
        )
        .join("")
    : '<p class="muted">No open tasks.</p>';
  $("#activityFeed").innerHTML = d.activity.length
    ? d.activity
        .map(
          (a) =>
            `<div class="feedItem"><div class="feedMain"><strong>${esc(a.title)}</strong><span class="muted">${esc(a.lead_name || a.booking_name || a.actor || "System")}</span></div><span class="feedMeta">${dt(a.created_at)}</span></div>`,
        )
        .join("")
    : '<p class="muted">Activity will appear as the team works leads and bookings.</p>';
}
async function loadLeads() {
  state.leads = await api("/api/leads");
  const counts = Object.fromEntries(
    leadStatuses.map(([k]) => [
      k,
      state.leads.filter((x) => x.status === k).length,
    ]),
  );
  $("#leadPipeline").innerHTML = leadStatuses
    .map(
      ([k, l]) =>
        `<article class="pipelineCard"><strong>${counts[k]}</strong><span>${l}</span></article>`,
    )
    .join("");
  $("#leadTable").innerHTML = state.leads.length
    ? table(
        [
          "Customer",
          "Event",
          "Requested",
          "Guests",
          "Assigned",
          "Value",
          "Status",
          "Open tasks",
        ],
        state.leads.map((l) => [
          `${esc(l.customer_name)}<div class="muted">${esc(l.customer_email || l.customer_phone)}</div>`,
          cap(l.event_type),
          dateOnly(l.requested_date),
          l.guest_count || "—",
          esc(l.assigned_to),
          money(l.estimated_value),
          `<span class="statusBadge ${l.status}">${cap(l.status)}</span>`,
          l.open_tasks,
        ]),
        state.leads,
        "lead",
      )
    : '<div class="empty"><h2>No leads yet</h2><p>Create the first inquiry to start the sales pipeline.</p></div>';
}
async function loadYachts() {
  state.yachts = await api("/api/yachts");
  $("#yachtGrid").innerHTML = state.yachts
    .map(
      (y) =>
        `<article class="card" data-type="yacht" data-id="${y.id}"><div class="row"><h2>${esc(y.name)}</h2><span class="pill ${y.active ? "" : "off"}">${y.active ? "ACTIVE" : "INACTIVE"}</span></div><div class="capacityNum">${y.capacity}</div><p>maximum guests</p><p class="small">${(y.amenities || []).slice(0, 4).map(esc).join(" · ")}</p></article>`,
    )
    .join("");
}
async function loadExperiences() {
  state.experiences = await api("/api/experiences");
  $("#experienceTable").innerHTML = table(
    ["Experience", "Category", "Duration", "Status"],
    state.experiences.map((x) => [
      esc(x.name),
      cap(x.category),
      x.duration_hours ? `${x.duration_hours} hours` : "Configurable",
      x.active ? "Active" : "Inactive",
    ]),
    state.experiences,
    "experience",
  );
}
async function loadAddons() {
  state.addons = await api("/api/add-ons");
  $("#addonTable").innerHTML = table(
    ["Add-on", "Category", "Price", "Restrictions"],
    state.addons.map((x) => [
      esc(x.name),
      esc(x.category),
      x.price == null ? "Quote" : money(x.price),
      (x.yacht_restrictions || []).join(", ") || "All yachts",
    ]),
    state.addons,
    "addon",
  );
}
async function loadPackages() {
  state.packages = await api("/api/packages");
  $("#packageTable").innerHTML = table(
    ["Template", "Experience", "Base", "Included", "Deposit", "Status"],
    state.packages.map((x) => [
      esc(x.name),
      esc(x.experience_name),
      money(x.base_price),
      x.included_guests,
      x.deposit_type === "percentage"
        ? `${x.deposit_value}%`
        : x.deposit_type === "fixed"
          ? money(x.deposit_value)
          : "Full",
      x.active ? "Active" : "Inactive",
    ]),
    state.packages,
    "package",
  );
}
async function loadBookings() {
  state.bookings = await api("/api/bookings");
  $("#bookingTable").innerHTML = state.bookings.length
    ? `<table><thead><tr><th>Confirmation</th><th>Customer</th><th>Departure</th><th>Yacht</th><th>Guests</th><th>Total</th><th>Deposit</th><th>Status</th></tr></thead><tbody>${state.bookings.map((b) => `<tr><td>${esc(b.confirmation_code)}</td><td>${esc(b.customer_name)}</td><td>${dt(b.departure_at)}</td><td>${esc(b.yacht_name)}</td><td>${b.guest_count}</td><td>${money(b.subtotal)}</td><td>${money(b.deposit_due)}</td><td><select class="statusSelect" data-booking-status="${b.id}">${statuses.map((s) => `<option value="${s[0]}" ${b.status === s[0] ? "selected" : ""}>${s[1]}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table>`
    : '<div class="empty"><h2>No bookings yet</h2></div>';
  $$("[data-booking-status]").forEach(
    (s) =>
      (s.onchange = async () => {
        await api(`/api/bookings/${s.dataset.bookingStatus}/status`, {
          method: "PUT",
          body: JSON.stringify({ status: s.value }),
        });
        await loadDashboard();
      }),
  );
}
async function loadQuotes() {
  state.quotes = await api("/api/quotes");
  $("#quoteTable").innerHTML = state.quotes.length
    ? table(
        ["Quote", "Customer", "Experience", "Yacht", "Guests", "Charter date"],
        state.quotes.map((q) => [
          esc(q.quote_code),
          `${esc(q.customer_name)}<div class="muted">${esc(q.customer_email || "")}</div>`,
          esc(q.experience_name || q.experience_id),
          esc(q.yacht_name || q.yacht_id),
          q.guest_count || "—",
          dt(q.charter_at),
        ]),
        state.quotes,
        "quote",
      )
    : '<div class="empty"><h2>No quotes yet</h2></div>';
}
async function loadTasks() {
  state.tasks = await api("/api/tasks");
  $("#taskTable").innerHTML = state.tasks.length
    ? table(
        ["Task", "Customer", "Assigned", "Due", "Priority", "Status"],
        state.tasks.map((t) => [
          esc(t.title),
          esc(t.customer_name || "General"),
          esc(t.assigned_to),
          `<span class="${t.status === "open" && new Date(t.due_at) < new Date() ? "overdue" : ""}">${dt(t.due_at)}</span>`,
          `<span class="priority-${t.priority}">${cap(t.priority)}</span>`,
          cap(t.status),
        ]),
        state.tasks,
        "task",
      )
    : '<div class="empty"><h2>No tasks</h2></div>';
}
async function loadAdmin() {
  [state.rules, state.holidays, state.payments] = await Promise.all([
    api("/api/business-rules"),
    api("/api/holiday-rules"),
    api("/api/payment-methods"),
  ]);
  $("#ruleTable").innerHTML = table(
    ["Rule", "Value", "Status"],
    state.rules.map((r) => [
      esc(r.label),
      r.value_numeric ?? esc(r.value_text),
      r.active ? "Active" : "Inactive",
    ]),
    state.rules,
    "rule",
  );
  $("#holidayTable").innerHTML = table(
    ["Holiday", "Date", "Markup", "Status"],
    state.holidays.map((r) => [
      esc(r.name),
      `${r.month}/${r.day}`,
      `${r.markup_percent}%`,
      r.active ? "Active" : "Inactive",
    ]),
    state.holidays,
    "holiday",
  );
  $("#paymentTable").innerHTML = table(
    ["Method", "Fee", "Status"],
    state.payments.map((r) => [
      esc(r.name),
      r.fee_type === "percentage" ? `${r.fee_value}%` : money(r.fee_value),
      r.active ? "Active" : "Inactive",
    ]),
    state.payments,
    "payment",
  );
}
function bindRows() {
  $$("[data-type][data-id]").forEach(
    (el) =>
      (el.onclick = () => {
        const map = {
          yacht: "yachts",
          experience: "experiences",
          addon: "addons",
          package: "packages",
          quote: "quotes",
          task: "tasks",
          lead: "leads",
          rule: "rules",
          holiday: "holidays",
          payment: "payments",
        };
        openEditor(
          el.dataset.type,
          state[map[el.dataset.type]].find((x) => x.id == el.dataset.id),
        );
      }),
  );
}
$("#newYacht").onclick = () => openEditor("yacht");
$("#newExperience").onclick = () => openEditor("experience");
$("#newAddon").onclick = () => openEditor("addon");
$("#newPackage").onclick = () => openEditor("package");
$("#newBooking").onclick = () => openEditor("booking");
$("#newQuote").onclick = () => openEditor("quote");
$("#newTask").onclick = () => openEditor("task");
$("#newLead").onclick = () => openEditor("lead");
function input(n, l, v = "", req = false, t = "text", cls = "") {
  return `<label class="${cls}">${l}${t === "textarea" ? `<textarea name="${n}">${esc(v)}</textarea>` : `<input name="${n}" type="${t}" value="${esc(v ?? "")}" ${req ? "required" : ""} ${t === "number" ? 'step="0.01" min="0"' : ""}>`}</label>`;
}
function select(n, l, v, opts, req = false) {
  return `<label>${l}<select name="${n}" ${req ? "required" : ""}>${opts.map((o) => `<option value="${esc(o[0])}" ${String(v) === String(o[0]) ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></label>`;
}
function openEditor(type, item = null) {
  state.type = type;
  state.editing = item;
  $("#formError").textContent = "";
  $("#pricingPreview").classList.add("hidden");
  $("#editorEyebrow").textContent = ["booking", "lead", "task"].includes(type)
    ? "SALES & RESERVATIONS"
    : "H2OH COMMAND CENTER";
  $("#editorTitle").textContent = `${item ? "Edit" : "Add"} ${cap(type)}`;
  $("#editorFields").innerHTML = fields(type, item || {});
  $("#editor").showModal();
  if (type === "booking")
    $$("#editorFields input, #editorFields select").forEach((el) =>
      el.addEventListener("change", previewPricing),
    );
}
function fields(t, x) {
  if (t === "lead")
    return `${input("customer_name", "Customer name", x.customer_name, true)}${input("customer_email", "Email", x.customer_email, false, "email")}${input("customer_phone", "Phone", x.customer_phone)}${select(
      "event_type",
      "Event type",
      x.event_type || "private_charter",
      [
        ["private_charter", "Private charter"],
        ["wedding", "Wedding"],
        ["birthday", "Birthday"],
        ["bachelorette", "Bachelorette"],
        ["bachelor", "Bachelor"],
        ["corporate", "Corporate"],
        ["anniversary", "Anniversary"],
        ["other", "Other"],
      ],
    )}${input("requested_date", "Requested date", x.requested_date ? String(x.requested_date).slice(0, 10) : "", false, "date")}${input("guest_count", "Guests", x.guest_count, false, "number")}${select(
      "source",
      "Lead source",
      x.source || "website",
      [
        ["website", "Website"],
        ["phone", "Phone"],
        ["email", "Email"],
        ["hotel", "Hotel / concierge"],
        ["referral", "Referral"],
        ["social", "Social media"],
        ["walk_in", "Walk-in"],
        ["other", "Other"],
      ],
    )}${input("assigned_to", "Assigned salesperson", x.assigned_to || "mack@h2ohcruises.com", true, "email")}${select("status", "Pipeline status", x.status || "new", leadStatuses)}${input("estimated_value", "Estimated value", x.estimated_value || 0, false, "number")}${input("lost_reason", "Lost reason", x.lost_reason)}${input("notes", "Notes", x.notes, false, "textarea", "wide")}`;
  if (t === "yacht")
    return `${input("name", "Yacht name", x.name, true)}${input("capacity", "Capacity", x.capacity, true, "number")}${input("home_marina", "Home marina", x.home_marina)}${select(
      "active",
      "Status",
      x.active ?? true,
      [
        ["true", "Active"],
        ["false", "Inactive"],
      ],
    )}${input("amenities", "Amenities, comma separated", (x.amenities || []).join(", "), false, "text", "wide")}${input("description", "Description", x.description, false, "textarea", "wide")}`;
  if (t === "experience")
    return `${select("category", "Category", x.category || "private", [
      ["private", "Private"],
      ["wedding", "Wedding"],
      ["bachelorette", "Bachelorette"],
      ["bachelor", "Bachelor"],
      ["corporate", "Corporate"],
      ["celebration", "Celebration"],
    ])}${input("name", "Experience name", x.name, true)}${input("duration_hours", "Duration hours", x.duration_hours, false, "number")}${select(
      "active",
      "Status",
      x.active ?? true,
      [
        ["true", "Active"],
        ["false", "Inactive"],
      ],
    )}${input("description", "Description", x.description, false, "textarea", "wide")}`;
  if (t === "addon")
    return `${input("category", "Category", x.category, true)}${input("name", "Add-on name", x.name, true)}${select(
      "pricing_type",
      "Pricing type",
      x.pricing_type || "quote",
      [
        ["flat", "Flat"],
        ["per_person", "Per person"],
        ["per_hour", "Per hour"],
        ["quote", "Quote"],
      ],
    )}${input("price", "Price", x.price, false, "number")}${input("yacht_restrictions", "Yacht restrictions", (x.yacht_restrictions || []).join(", "), false, "text", "wide")}${select(
      "active",
      "Status",
      x.active ?? true,
      [
        ["true", "Active"],
        ["false", "Inactive"],
      ],
    )}`;
  if (t === "package")
    return `${select(
      "experience_id",
      "Experience",
      x.experience_id || "",
      state.experiences.map((e) => [e.id, e.name]),
      true,
    )}${input("name", "Template name", x.name, true)}${input("base_price", "Base price", x.base_price ?? 0, true, "number")}${input("included_guests", "Included guests", x.included_guests ?? 1, true, "number")}${input("additional_guest_price", "Additional guest price", x.additional_guest_price ?? 0, true, "number")}${select(
      "deposit_type",
      "Deposit type",
      x.deposit_type || "percentage",
      [
        ["percentage", "Percentage"],
        ["fixed", "Fixed"],
        ["full", "Full payment"],
      ],
    )}${input("deposit_value", "Deposit value", x.deposit_value ?? 25, true, "number")}${select(
      "active",
      "Status",
      x.active ?? true,
      [
        ["true", "Active"],
        ["false", "Inactive"],
      ],
    )}${input("description", "Description", x.description, false, "textarea", "wide")}`;
  if (t === "quote")
    return `${input("customer_name", "Customer name", x.customer_name || "", true)}${input("customer_email", "Customer email", x.customer_email || "", false, "email")}${select(
      "experience_id",
      "Experience",
      x.experience_id || "",
      state.experiences.filter((e) => e.active).map((e) => [e.id, e.name]),
      true,
    )}${select(
      "yacht_id",
      "Yacht",
      x.yacht_id || "",
      state.yachts
        .filter((y) => y.active)
        .map((y) => [y.id, `${y.name} (${y.capacity})`]),
      true,
    )}`;
  if (t === "booking")
    return `${input("customer_name", "Customer name", "", true)}${input("customer_email", "Customer email", "", true, "email")}${input("customer_phone", "Phone")}${input("guest_count", "Total guests", 1, true, "number")}${input("adults", "Adults", 1, true, "number")}${input("children_5_plus", "Children age 5+", 0, true, "number")}${input("children_under_5", "Children under 5", 0, true, "number")}${select(
      "experience_id",
      "Experience",
      "",
      state.experiences.filter((e) => e.active).map((e) => [e.id, e.name]),
      true,
    )}${select("package_id", "Package template", "", [["", "No package"], ...state.packages.filter((p) => p.active).map((p) => [p.id, `${p.experience_name} — ${p.name}`])])}${select(
      "yacht_id",
      "Yacht",
      "",
      state.yachts
        .filter((y) => y.active)
        .map((y) => [y.id, `${y.name} (${y.capacity})`]),
      true,
    )}${select("payment_method_id", "Payment method", "", [["", "Not selected"], ...state.payments.filter((p) => p.active).map((p) => [p.id, p.name])])}${input("departure_at", "Departure", "", true, "datetime-local")}${select("status", "Status", "inquiry", statuses)}${input("assigned_to", "Sales follow-up assigned to", "mack@h2ohcruises.com")}${input("notes", "Notes", "", false, "textarea", "wide")}`;
  if (t === "task")
    return `${input("title", "Task title", x.title, true)}${select("lead_id", "Related lead", x.lead_id || "", [["", "No lead"], ...state.leads.map((l) => [l.id, l.customer_name])])}${select("booking_id", "Related booking", x.booking_id || "", [["", "No booking"], ...state.bookings.map((b) => [b.id, `${b.confirmation_code} — ${b.customer_name}`])])}${select(
      "task_type",
      "Type",
      x.task_type || "follow_up",
      [
        ["follow_up", "Follow-up"],
        ["call", "Call"],
        ["email", "Email"],
        ["payment", "Payment"],
        ["operations", "Operations"],
        ["other", "Other"],
      ],
    )}${input("assigned_to", "Assigned to", x.assigned_to || "mack@h2ohcruises.com", true)}${input("due_at", "Due", x.due_at ? new Date(x.due_at).toISOString().slice(0, 16) : "", true, "datetime-local")}${select(
      "priority",
      "Priority",
      x.priority || "normal",
      [
        ["low", "Low"],
        ["normal", "Normal"],
        ["high", "High"],
        ["urgent", "Urgent"],
      ],
    )}${select("status", "Status", x.status || "open", [
      ["open", "Open"],
      ["completed", "Completed"],
      ["cancelled", "Cancelled"],
    ])}${input("notes", "Notes", x.notes, false, "textarea", "wide")}`;
  if (t === "rule")
    return `${input("label", "Label", x.label, true)}${input("value_numeric", "Numeric value", x.value_numeric, false, "number")}${input("value_text", "Text value", x.value_text)}${select(
      "active",
      "Status",
      x.active,
      [
        ["true", "Active"],
        ["false", "Inactive"],
      ],
    )}${input("description", "Description", x.description, false, "textarea", "wide")}`;
  if (t === "holiday")
    return `${input("name", "Holiday", x.name, true)}${input("month", "Month", x.month, true, "number")}${input("day", "Day", x.day, true, "number")}${input("markup_percent", "Markup percent", x.markup_percent, true, "number")}${select(
      "active",
      "Status",
      x.active,
      [
        ["true", "Active"],
        ["false", "Inactive"],
      ],
    )}`;
  return `${input("name", "Payment method", x.name, true)}${select(
    "fee_type",
    "Fee type",
    x.fee_type,
    [
      ["percentage", "Percentage"],
      ["fixed", "Fixed amount"],
    ],
  )}${input("fee_value", "Fee value", x.fee_value, true, "number")}${select(
    "active",
    "Status",
    x.active,
    [
      ["true", "Active"],
      ["false", "Inactive"],
    ],
  )}`;
}
async function previewPricing() {
  const f = Object.fromEntries(new FormData($("#editorForm")));
  if (!f.guest_count) return;
  try {
    const p = await api("/api/pricing/preview", {
      method: "POST",
      body: JSON.stringify(f),
    });
    $("#pricingPreview").innerHTML =
      `<h3>Live pricing preview</h3><div class="bookingSummary"><div><span>Total</span><strong>${money(p.subtotal)}</strong></div><div><span>Deposit</span><strong>${money(p.depositDue)}</strong></div><div><span>Balance</span><strong>${money(p.balanceDue)}</strong></div></div><p>Holiday markup: ${money(p.holidayMarkup)} · Marina fee: ${money(p.marinaFee)} · Payment fee: ${money(p.processingFee)}</p>`;
    $("#pricingPreview").classList.remove("hidden");
  } catch (e) {
    $("#pricingPreview").classList.add("hidden");
  }
}
$("#closeEditor").onclick = $("#cancelEditor").onclick = () =>
  $("#editor").close();
$("#editorForm").onsubmit = async (e) => {
  e.preventDefault();

  const d = Object.fromEntries(new FormData(e.target));

  if ("active" in d) {
    d.active = d.active === "true";
  }

  if (state.type === "yacht") {
    d.amenities = (d.amenities || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (state.type === "addon") {
    d.yacht_restrictions = (d.yacht_restrictions || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    d.all_charters = true;
  }

  const bases = {
    yacht: "/api/yachts",
    experience: "/api/experiences",
    addon: "/api/add-ons",
    package: "/api/packages",
    booking: "/api/bookings",
    quote: "/api/quotes",
    task: "/api/tasks",
    lead: "/api/leads",
    rule: "/api/business-rules",
    holiday: "/api/holiday-rules",
    payment: "/api/payment-methods",
  };

  try {
    await api(
      state.editing
        ? `${bases[state.type]}/${state.editing.id}`
        : bases[state.type],
      {
        method: state.editing ? "PUT" : "POST",
        body: JSON.stringify(d),
      },
    );

    $("#editor").close();
    await loadAll();
  } catch (x) {
    $("#formError").textContent = x.message;
  }
};
$("#findYachts").onclick = async () => {
  try {
    const ys = await api(
      `/api/yachts/eligible/${Number($("#guestCount").value)}`,
    );
    $("#capacityResults").innerHTML =
      ys
        .map(
          (y) =>
            `<article class="card"><h2>${esc(y.name)}</h2><div class="capacityNum">${y.capacity}</div><p>maximum guests</p></article>`,
        )
        .join("") || "<p>No active yacht can accommodate this group.</p>";
  } catch (e) {
    $("#capacityResults").innerHTML = `<p class="error">${esc(e.message)}</p>`;
  }
};
$("#convertQuote").onclick = async () => {
  try {
    if (!state.editing || state.type !== "quote") {
      alert("Open a quote first, then click Convert to Booking.");
      return;
    }

    const result = await api(
      `/api/quotes/${state.editing.id}/convert`,
      { method: "POST" },
    );

    alert(`Booking ${result.booking.confirmation_code} created.`);

    $("#editor").close();
    await loadQuotes();
    await loadBookings();
    await loadDashboard();
    go("bookings");
  } catch (error) {
    alert(error.message);
  }
};
boot();
