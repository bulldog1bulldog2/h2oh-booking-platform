// Dashboard frontend module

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
