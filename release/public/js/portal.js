const token = window.location.pathname.split("/").pop();

const guestName = document.getElementById("guestName");
const experienceName = document.getElementById("experienceName");
const quoteSummary = document.getElementById("quoteSummary");

loadQuote();

async function loadQuote() {
    try {

        const response = await fetch(`/api/portal/quotes/${token}`);

        if (!response.ok) {
            throw new Error("Unable to load quote.");
        }

        const data = await response.json();
        const q = data.quote;
updateTimeline(q);
        guestName.textContent = `Welcome aboard, ${q.customer_name}!`;

        experienceName.textContent =
            `${q.experience.name} • ${q.yacht.name}`;

        quoteSummary.innerHTML = `
            <div class="summary-item">
                <span class="summary-label">Charter Date</span>
                <div class="summary-value">
                    ${new Date(q.charter_at).toLocaleString()}
                </div>
            </div>

            <div class="summary-item">
                <span class="summary-label">Guests</span>
                <div class="summary-value">
                    ${q.guest_count}
                </div>
            </div>

            <div class="summary-item">
                <span class="summary-label">Status</span>
                <div class="summary-value">
                    ${q.status}
                </div>
            </div>

            <div class="summary-item">
                <span class="summary-label">Subtotal</span>
                <div class="summary-value">
                    $${q.pricing.subtotal}
                </div>
            </div>

            <div class="summary-item">
                <span class="summary-label">Deposit Due</span>
                <div class="summary-value">
                    $${q.pricing.deposit_due}
                </div>
            </div>

            <div class="summary-item">
                <span class="summary-label">Balance Due</span>
                <div class="summary-value">
                    $${q.pricing.balance_due}
                </div>
            </div>
        `;

    } catch (err) {

        quoteSummary.innerHTML = `
            <div class="error-message">
                ${err.message}
            </div>
        `;

        console.error(err);
    }
}