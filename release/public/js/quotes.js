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
    : '<div class="empty"><h2>No quotes yet</h2></div>';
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
