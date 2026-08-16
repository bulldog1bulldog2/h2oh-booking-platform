// Quote Builder frontend module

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
          : '<div class="empty"><h2>No quotesyet</h2></div>';

  await loadPendingQuoteChanges();
}

async function loadPendingQuoteChanges() {
  const panel = $("#pendingQuoteChanges");
  const count = $("#pendingQuoteChangeCount");
  const list = $("#pendingQuoteChangeList");

  try {
    const pending = await api("/api/quotes/pending-review");

    count.textContent = pending.length;

    if (!pending.length) {
      panel.classList.add("hidden");
      list.innerHTML = "";
      return;
    }

    panel.classList.remove("hidden");

    list.innerHTML = pending
      .map((item) => {
        const eventData = item.event_data || {};
        const oldValues = eventData.old || {};
        const newValues = eventData.new || {};

        const oldGuestCount =
          oldValues.guest_count ?? "—";

        const newGuestCount =
          newValues.guest_count ?? item.guest_count ?? "—";

        const requestedAt = item.event_created_at
          ? dt(item.event_created_at)
          : "—";

        return `
          <article class="pending-change-item">
            <div class="pending-change-main">
              <div>
                <p class="eyebrow">QUOTE ${esc(item.quote_code)}</p>
                <h3>${esc(item.customer_name)}</h3>
                <p class="muted">
                  ${esc(item.customer_email || "")}
                </p>
              </div>

              <span class="pill">
                Pending Review
              </span>
            </div>

            <div class="pending-change-details">
              <div>
                <span class="muted">Change</span>
                <strong>Guest Count Updated</strong>
              </div>

              <div>
                <span class="muted">Previous Guests</span>
                <strong>${oldGuestCount}</strong>
              </div>

              <div>
                <span class="muted">New Guests</span>
                <strong>${newGuestCount}</strong>
              </div>

              <div>
                <span class="muted">Version</span>
                <strong>${item.current_version ?? "—"}</strong>
              </div>

              <div>
                <span class="muted">Submitted</span>
                <strong>${requestedAt}</strong>
              </div>
            </div>

           <div class="pending-change-actions">
  <button
    type="button"
    class="secondary"
    data-review-quote="${item.quote_id}"
  >
    Review Quote
  </button>

  <button
    type="button"
    data-approve-quote="${item.quote_id}"
  >
    Approve Changes
  </button>
</div>
          </article>
        `;
      })
      .join("");

    $$("[data-review-quote]").forEach((button) => {
      button.onclick = () => {
        const quote = state.quotes.find(
          (q) => q.id == button.dataset.reviewQuote
        );

        if (!quote) {
          alert("Unable to find this quote in the Quote Builder.");
          return;
        }

        openEditor("quote", quote);
      };
    });
    $$("[data-approve-quote]").forEach((button) => {
  button.onclick = async () => {
    const quoteId = button.dataset.approveQuote;

    const confirmed = window.confirm(
      "Approve these customer changes?"
    );

    if (!confirmed) return;

    button.disabled = true;
    button.textContent = "Approving...";

    try {
      const result = await api(
        `/api/quotes/${quoteId}/approve-customer-changes`,
        {
          method: "POST",
        }
      );

      alert(result.message || "Customer changes approved.");

      await loadQuotes();
    } catch (error) {
      alert(error.message);
      button.disabled = false;
      button.textContent = "Approve Changes";
    }
  };
});
  } catch (error) {
    panel.classList.remove("hidden");
    count.textContent = "!";

    list.innerHTML = `
      <p class="error">
        ${esc(error.message)}
      </p>
    `;
  }
}
$("#newQuote").onclick = () => openEditor("quote");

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
