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
function updateTimeline(quote) {
    const steps = [
        document.getElementById("stepQuote"),
        document.getElementById("stepCustomize"),
        document.getElementById("stepApprove"),
        document.getElementById("stepDeposit"),
        document.getElementById("stepBooked")
    ];

    steps.forEach(step => {
        step.classList.remove("active", "complete", "current");
    });

    let current = 1;

    switch (quote.status) {
        case "draft":
            current = 2;
            break;

        case "approved":
        case "accepted":
            current = 3;
            break;

        case "awaiting_deposit":
            current = 4;
            break;

        case "converted":
        case "deposit_paid":
        case "confirmed":
            current = 5;
            break;

        default:
            current = 2;
    }

    steps.forEach((step, index) => {
        const stepNumber = index + 1;
        const icon = step.querySelector(".timeline-icon");

        if (stepNumber < current) {
            step.classList.add("complete");
            icon.textContent = "✓";
        } else {
            icon.textContent = String(stepNumber);
        }

        if (stepNumber === current) {
            step.classList.add("current");
        }
    });
}