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
$("#newTask").onclick = () => openEditor("task");
$("#newLead").onclick = () => openEditor("lead");
function input(n, l, v = "", req = false, t = "text", cls = "") {
  return `<label class="${cls}">${l}${t === "textarea" ? `<textarea name="${n}">${esc(v)}</textarea>` : `<input name="${n}" type="${t}" value="${esc(v ?? "")}" ${req ? "required" : ""} ${t === "number" ? 'step="0.01" min="0"' : ""}>`}</label>`;
}
function select(n, l, v, opts, req = false) {
  return `<label>${l}<select name="${n}" ${req ? "required" : ""}>${opts.map((o) => `<option value="${esc(o[0])}" ${String(v) === String(o[0]) ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></label>`;
}
async function openEditor(type, item = null) {
  state.type = type;
  state.editing = item;
  state.quoteDiscountCode = null;
  $("#formError").textContent = "";
  $("#pricingPreview").classList.add("hidden");
  $("#editorEyebrow").textContent = ["booking", "lead", "task"].includes(type)
    ? "SALES & RESERVATIONS"
    : "H2OH COMMAND CENTER";
  $("#editorTitle").textContent = `${item ? "Edit" : "Add"} ${cap(type)}`;
  $("#editorFields").innerHTML = fields(type, item || {});
  $("#editor").showModal();
  if (type === "quote") {
  const applyDiscountButton = $("#applyQuoteDiscountCode");

  if (applyDiscountButton) {
    applyDiscountButton.onclick = async () => {
      const codeInput = $("#quoteDiscountCode");
      const status = $("#quoteDiscountCodeStatus");

      const code = String(codeInput?.value || "")
        .trim()
        .toUpperCase();

      if (!code) {
        status.textContent = "Enter a discount code.";
        return;
      }

      applyDiscountButton.disabled = true;
      status.textContent = "Checking code...";

      try {
        const result = await api(
          "/api/discount-codes/validate",
          {
            method: "POST",
            body: JSON.stringify({ code }),
          }
        );

        const discount = result.discountCode;

        state.quoteDiscountCode = discount;

        codeInput.value = discount.code;

        const remaining =
          discount.remainingUses === null
            ? "Unlimited uses"
            : `${discount.remainingUses} use${
                discount.remainingUses === 1 ? "" : "s"
              } remaining`;

        status.innerHTML = `
          <strong>${esc(discount.code)}</strong>
          — ${discount.discountPercent}% discount
          · ${esc(remaining)}
        `;

        await previewPricing();
      } catch (error) {
        state.quoteDiscountCode = null;
        status.textContent = error.message;
      } finally {
        applyDiscountButton.disabled = false;
      }
    };
  }
          const quoteAddonLines = $("#quoteAddonLines");
    const quoteAddonSearch = $("#quoteAddonSearch");
    const addQuoteAddonButton = $("#addQuoteAddon");

    const selectedQuoteAddons = new Map();

    const renderQuoteAddonLines = () => {
      if (!quoteAddonLines) return;

      quoteAddonLines.innerHTML = Array.from(
        selectedQuoteAddons.values()
      )
        .map((item) => {
          const catalogPrice = Number(
            item.catalog_price ?? item.price ?? 0
          );

          const unitPrice = Number(
            item.unit_price ?? catalogPrice
          );

          const quantity = Number(item.quantity || 1);
          const lineTotal = quantity * unitPrice;
          const overridden =
            Math.abs(unitPrice - catalogPrice) > 0.009;

          return `
            <div
              class="quote-addon-line"
              data-quote-addon-line="${item.id}"
            >
              <div class="quote-addon-line-main">
                <div>
                  <strong>${esc(item.name)}</strong>
                  <div class="muted">
                    ${esc(item.category || "")}
                  </div>
                </div>

                <label>
                  Qty
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value="${quantity}"
                    data-addon-line-quantity="${item.id}"
                  >
                </label>

                <label>
                  Unit price
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value="${unitPrice.toFixed(2)}"
                    data-addon-line-price="${item.id}"
                  >
                </label>

                <div class="quote-addon-line-total">
                  <span>Line total</span>
                  <strong>${money(lineTotal)}</strong>
                </div>

                <button
                  type="button"
                  class="secondary"
                  data-remove-quote-addon="${item.id}"
                >
                  Remove
                </button>
              </div>

              ${
                overridden
                  ? `
                    <label class="wide">
                      Override reason
                      <input
                        type="text"
                        value="${esc(item.override_reason || "")}"
                        placeholder="Why was this price changed?"
                        data-addon-line-reason="${item.id}"
                      >
                    </label>
                  `
                  : ""
              }
            </div>
          `;
        })
        .join("");

      bindQuoteAddonLineEvents();
    };

    const collectQuoteAddons = () =>
      Array.from(selectedQuoteAddons.values()).map((item) => ({
        add_on_id: Number(item.id),
        quantity: Number(item.quantity || 1),
        unit_price: Number(
          item.unit_price ??
            item.catalog_price ??
            item.price ??
            0
        ),
        override_reason: item.override_reason || "",
      }));

    const saveQuoteAddons = async () => {
      if (!item?.id) return;

      await api(`/api/quotes/${item.id}/add-ons`, {
        method: "PUT",
        body: JSON.stringify({
          items: collectQuoteAddons(),
        }),
      });
    };

    const refreshQuoteAddons = async () => {
      renderQuoteAddonLines();

      try {
        await saveQuoteAddons();
        await previewPricing();
      } catch (error) {
        $("#formError").textContent = error.message;
      }
    };

    function bindQuoteAddonLineEvents() {
      $$("[data-addon-line-quantity]").forEach((input) => {
        input.onchange = async () => {
          const addon = selectedQuoteAddons.get(
            Number(input.dataset.addonLineQuantity)
          );

          if (!addon) return;

          addon.quantity = Math.max(
            1,
            Number(input.value || 1)
          );

          await refreshQuoteAddons();
        };
      });

      $$("[data-addon-line-price]").forEach((input) => {
        input.onchange = async () => {
          const addon = selectedQuoteAddons.get(
            Number(input.dataset.addonLinePrice)
          );

          if (!addon) return;

          addon.unit_price = Math.max(
            0,
            Number(input.value || 0)
          );

          await refreshQuoteAddons();
        };
      });

      $$("[data-addon-line-reason]").forEach((input) => {
        input.onchange = async () => {
          const addon = selectedQuoteAddons.get(
            Number(input.dataset.addonLineReason)
          );

          if (!addon) return;

          addon.override_reason = input.value || "";

          await refreshQuoteAddons();
        };
      });

      $$("[data-remove-quote-addon]").forEach((button) => {
        button.onclick = async () => {
          selectedQuoteAddons.delete(
            Number(button.dataset.removeQuoteAddon)
          );

          await refreshQuoteAddons();
        };
      });
    }

    if (addQuoteAddonButton && quoteAddonSearch) {
      addQuoteAddonButton.onclick = async () => {
        const searchValue = quoteAddonSearch.value
          .trim()
          .toLowerCase();

        const addon = state.addons.find(
          (candidate) =>
            candidate.active &&
            candidate.name.toLowerCase() === searchValue
        );

        if (!addon) {
          $("#formError").textContent =
            "Select an add-on from the suggested list.";
          return;
        }

        if (!selectedQuoteAddons.has(Number(addon.id))) {
          selectedQuoteAddons.set(Number(addon.id), {
            ...addon,
            id: Number(addon.id),
            catalog_price: Number(addon.price || 0),
            unit_price: Number(addon.price || 0),
            quantity: 1,
            override_reason: "",
          });
        }

        quoteAddonSearch.value = "";
        $("#formError").textContent = "";

        await refreshQuoteAddons();
      };
    }

    if (item?.id) {
      try {
        const savedAddons = await api(
          `/api/quotes/${item.id}/add-ons`
        );

        savedAddons.forEach((saved) => {
          selectedQuoteAddons.set(
            Number(saved.add_on_id),
            {
              id: Number(saved.add_on_id),
              name: saved.name,
              category: saved.category,
              catalog_price: Number(
                saved.catalog_price || 0
              ),
              unit_price: Number(saved.unit_price || 0),
              quantity: Number(saved.quantity || 1),
              override_reason:
                saved.override_reason || "",
            }
          );
        });

        renderQuoteAddonLines();
      } catch (error) {
        $("#formError").textContent = error.message;
      }
    }
}
  if (["booking", "quote"].includes(type)) {
  $$("#editorFields input, #editorFields select").forEach((el) =>
    el.addEventListener("change", previewPricing),
  );

  previewPricing();
}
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
  return `
    <div class="form-section wide">
      <h3>Customer & Charter</h3>
    </div>

    ${input(
      "customer_name",
      "Customer name",
      x.customer_name || "",
      true,
    )}

    ${input(
      "customer_email",
      "Customer email",
      x.customer_email || "",
      false,
      "email",
    )}

    ${input(
      "customer_phone",
      "Phone",
      x.customer_phone || "",
    )}

    ${input(
      "charter_at",
      "Charter date & time",
      x.charter_at
        ? new Date(x.charter_at).toISOString().slice(0, 16)
        : "",
      false,
      "datetime-local",
    )}

    ${select(
      "experience_id",
      "Experience",
      x.experience_id || "",
      state.experiences
        .filter((e) => e.active)
        .map((e) => [e.id, e.name]),
      true,
    )}

    ${select(
      "package_id",
      "Package",
      x.package_id || "",
      [
        ["", "No package selected"],
        ...state.packages
          .filter((p) => p.active)
          .map((p) => [
            p.id,
            `${p.experience_name} — ${p.name}`,
          ]),
      ],
    )}

    ${select(
      "yacht_id",
      "Yacht",
      x.yacht_id || "",
      state.yachts
        .filter((y) => y.active)
        .map((y) => [
          y.id,
          `${y.name} (${y.capacity})`,
        ]),
      true,
    )}

    <div class="form-section wide">
      <h3>Guests</h3>
    </div>

    ${input(
      "adults",
      "Adults",
      x.adults ?? 1,
      true,
      "number",
    )}

    ${input(
      "children_5_plus",
      "Children age 5+",
      x.children_5_plus ?? 0,
      true,
      "number",
    )}

    ${input(
      "children_under_5",
      "Children under 5",
      x.children_under_5 ?? 0,
      true,
      "number",
    )}

    ${input(
      "guest_count",
      "Total guests",
      x.guest_count ?? 1,
      true,
      "number",
    )}

    <div class="form-section wide">
     <div class="form-section wide">
  <h3>Discount Code</h3>

  <div class="discount-code-row">
    <label>
      Promo code
      <input
        name="discount_code"
        id="quoteDiscountCode"
        type="text"
        value=""
        placeholder="Example: WAVES10"
        autocomplete="off"
      >
    </label>

    <button
      type="button"
      class="secondary"
      id="applyQuoteDiscountCode"
    >
      Apply Code
    </button>
  </div>

  <div
    id="quoteDiscountCodeStatus"
    class="muted"
  ></div>
</div>
    <h3>Pricing</h3>
    </div>

    ${input(
      "base_price",
      "Base package price",
      x.base_price ?? x.subtotal ?? 0,
      false,
      "number",
    )}

    ${input(
      "additional_guest_total",
      "Additional guest charges",
      x.additional_guest_total ?? 0,
      false,
      "number",
    )}

    ${input(
      "additional_hour_total",
      "Additional hour charges",
      x.additional_hour_total ?? 0,
      false,
      "number",
    )}

    ${input(
      "transportation_total",
      "Transportation",
      x.transportation_total ?? 0,
      false,
      "number",
    )}

    ${input(
      "marina_fee",
      "Marina fee",
      x.marina_fee ?? 0,
      false,
      "number",
    )}

    ${input(
      "discount_total",
      "Discount / adjustment",
      x.discount_total ?? 0,
      false,
      "number",
    )}

    ${input(
      "subtotal",
      "Subtotal",
      x.subtotal ?? 0,
      false,
      "number",
    )}

    ${input(
      "deposit_due",
      "Deposit due",
      x.deposit_due ?? 0,
      false,
      "number",
    )}

    ${input(
      "balance_due",
      "Balance due",
      x.balance_due ?? 0,
      false,
      "number",
    )}

<div class="form-section wide">
  <h3>Add-ons</h3>

  <div class="quote-addon-picker">
    <label>
      Find an add-on
      <input
        id="quoteAddonSearch"
        type="text"
        list="quoteAddonOptions"
        placeholder="Start typing an add-on..."
        autocomplete="off"
      >
    </label>

    <datalist id="quoteAddonOptions">
      ${state.addons
        .filter((addon) => addon.active)
        .map(
          (addon) =>
            `<option value="${esc(addon.name)}"></option>`
        )
        .join("")}
    </datalist>

    <button
      type="button"
      class="secondary"
      id="addQuoteAddon"
    >
      Add
    </button>
  </div>

  <div id="quoteAddonLines"></div>
</div>
    <div class="form-section wide">
      <h3>Change History</h3>
      <div id="quoteChangeHistory">
        <p class="muted">
          Original values and customer-requested changes will load here.
        </p>
      </div>
    </div>

    ${input(
      "customer_notes",
      "Customer notes",
      x.customer_notes || "",
      false,
      "textarea",
      "wide",
    )}

    ${input(
      "internal_notes",
      "Internal staff notes",
      x.internal_notes || x.notes || "",
      false,
      "textarea",
      "wide",
    )}
  `;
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
  const form = $("#editorForm");
  if (!form) return;

  const f = Object.fromEntries(new FormData(form));

  if (!f.guest_count) return;

  // Quotes use charter_at; pricing API currently expects departure_at.
  if (state.type === "quote" && f.charter_at) {
    f.departure_at = f.charter_at;
  }

  // Send only the validated server-side discount code.
  if (state.type === "quote" && state.quoteDiscountCode) {
    f.discount_code = state.quoteDiscountCode.code;
  }
if (state.type === "quote") {
  f.add_ons = $$("[data-addon-line-quantity]").map((quantityInput) => {
    const addonId = quantityInput.dataset.addonLineQuantity;

    const priceInput = $(
      `[data-addon-line-price="${addonId}"]`
    );

    const quantity = Number(quantityInput.value || 0);
    const unitPrice = Number(priceInput?.value || 0);

    return {
      add_on_id: Number(addonId),
      quantity,
      unit_price: unitPrice,
      total: Math.round(quantity * unitPrice * 100) / 100,
    };
  });
}
  try {
    const p = await api("/api/pricing/preview", {
      method: "POST",
      body: JSON.stringify(f),
    });

    // Populate the visible Quote pricing fields.
    if (state.type === "quote") {
      const setValue = (name, value) => {
        const el = form.elements[name];
        if (el) el.value = Number(value || 0).toFixed(2);
      };

      setValue("base_price", p.basePrice);
      setValue("additional_guest_total", p.extraGuestAmount);
      setValue("marina_fee", p.marinaFee);
      setValue("discount_total", p.discountTotal);
      setValue("subtotal", p.subtotal);
      setValue("deposit_due", p.depositDue);
      setValue("balance_due", p.balanceDue);
    }

    $("#pricingPreview").innerHTML = `
      <h3>Live pricing preview</h3>

      <div class="bookingSummary">
        <div>
          <span>Total</span>
          <strong>${money(p.subtotal)}</strong>
        </div>

        <div>
          <span>Deposit</span>
          <strong>${money(p.depositDue)}</strong>
        </div>

        <div>
          <span>Balance</span>
          <strong>${money(p.balanceDue)}</strong>
        </div>
      </div>

      <p>
        Base: ${money(p.basePrice)}
        · Additional guests: ${money(p.extraGuestAmount)}
        · Add-ons: ${money(p.addOnTotal)}
        · Holiday markup: ${money(p.holidayMarkup)}
        · Marina fee: ${money(p.marinaFee)}
        · Payment fee: ${money(p.processingFee)}
        ${
          Number(p.discountTotal || 0) > 0
            ? ` · Discount: -${money(p.discountTotal)}`
            : ""
        }
      </p>
    `;

    $("#pricingPreview").classList.remove("hidden");
  } catch (e) {
    $("#pricingPreview").classList.add("hidden");

    if (state.type === "quote") {
      $("#formError").textContent = e.message;
    }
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

boot();
