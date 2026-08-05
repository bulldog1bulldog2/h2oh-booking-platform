const token = window.location.pathname.split("/").pop();

const guestName = document.getElementById("guestName");
const experienceName = document.getElementById("experienceName");
const quoteSummary = document.getElementById("quoteSummary");
const guestAdults = document.getElementById("guestAdults");
const guestChildren5Plus = document.getElementById("guestChildren5Plus");
const guestChildrenUnder5 = document.getElementById("guestChildrenUnder5");
const guestTotal = document.getElementById("guestTotal");
const saveGuestCount = document.getElementById("saveGuestCount");
const guestCountStatus = document.getElementById("guestCountStatus");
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
        guestAdults.value = q.adults ?? 0;
guestChildren5Plus.value = q.children_5_plus ?? 0;
guestChildrenUnder5.value = q.children_under_5 ?? 0;

updateGuestTotal();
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
const changeRequestForm = document.getElementById("changeRequestForm");
const changeRequestInput = document.getElementById("changeRequest");
const changeRequestStatus = document.getElementById("changeRequestStatus");
const submitChangeRequest = document.getElementById("submitChangeRequest");

changeRequestForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const message = changeRequestInput.value.trim();

    if (!message) {
        showChangeRequestStatus(
            "Please describe the change you would like to request.",
            "error"
        );
        return;
    }

    submitChangeRequest.disabled = true;
    submitChangeRequest.textContent = "Sending...";
    showChangeRequestStatus("Sending your request...", "");

    try {
        const response = await fetch(
            `/api/portal/quotes/${encodeURIComponent(token)}/change-requests`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    message
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Unable to send your request.");
        }

        changeRequestForm.reset();

        showChangeRequestStatus(
            data.message,
            "success"
        );

    } catch (error) {

        showChangeRequestStatus(
            error.message,
            "error"
        );

        console.error(error);

    } finally {

        submitChangeRequest.disabled = false;
        submitChangeRequest.textContent = "Send Request";

    }
});

function showChangeRequestStatus(message, type) {

    changeRequestStatus.textContent = message;

    changeRequestStatus.classList.remove(
        "success",
        "error"
    );

    if (type) {
        changeRequestStatus.classList.add(type);
    }
}
[
    guestAdults,
    guestChildren5Plus,
    guestChildrenUnder5
].forEach((input) => {
    input?.addEventListener("input", updateGuestTotal);
});

saveGuestCount?.addEventListener("click", async () => {
    const adults = Number(guestAdults.value);
    const children5Plus = Number(guestChildren5Plus.value);
    const childrenUnder5 = Number(guestChildrenUnder5.value);

    const values = [
        adults,
        children5Plus,
        childrenUnder5
    ];

    if (
        values.some(
            (value) => !Number.isInteger(value) || value < 0
        )
    ) {
        showGuestCountStatus(
            "Guest counts must be whole numbers of zero or greater.",
            "error"
        );
        return;
    }

    const total = adults + children5Plus + childrenUnder5;

    if (total < 1) {
        showGuestCountStatus(
            "A charter must have at least one guest.",
            "error"
        );
        return;
    }

    saveGuestCount.disabled = true;
    saveGuestCount.textContent = "Saving...";

    showGuestCountStatus(
        "Saving your guest count...",
        ""
    );

    try {
        const response = await fetch(
            `/api/portal/quotes/${encodeURIComponent(token)}`,
            {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    adults,
                    children_5_plus: children5Plus,
                    children_under_5: childrenUnder5
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error || "Unable to update the guest count."
            );
        }

        guestTotal.textContent = data.guests.guest_count;

        showGuestCountStatus(
            data.message,
            "success"
        );

        const guestSummary = document.querySelector(
            "#quoteSummary .summary-item:nth-child(2) .summary-value"
        );

        if (guestSummary) {
            guestSummary.textContent = data.guests.guest_count;
        }
    } catch (error) {
        showGuestCountStatus(
            error.message,
            "error"
        );

        console.error(error);
    } finally {
        saveGuestCount.disabled = false;
        saveGuestCount.textContent = "Save Guest Count";
    }
});

function updateGuestTotal() {
    const adults = Number(guestAdults?.value || 0);
    const children5Plus =
        Number(guestChildren5Plus?.value || 0);
    const childrenUnder5 =
        Number(guestChildrenUnder5?.value || 0);

    guestTotal.textContent =
        adults + children5Plus + childrenUnder5;
}

function showGuestCountStatus(message, type) {
    guestCountStatus.textContent = message;

    guestCountStatus.classList.remove(
        "success",
        "error"
    );

    if (type) {
        guestCountStatus.classList.add(type);
    }
}