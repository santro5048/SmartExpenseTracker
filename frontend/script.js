// ========================================
// SMART EXPENSE TRACKER
// COMPLETE FRONTEND JAVASCRIPT
// ========================================

const API_URL = "http://127.0.0.1:8000";

let expenses = [];
let recurringExpenses = [];

// AUTHENTICATION

let accessToken = localStorage.getItem("access_token");

let currentUser = null;

let categoryChart = null;
let monthlyChart = null;


// ========================================
// HELPER FUNCTIONS
// ========================================

const $ = (id) => document.getElementById(id);


function currency(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(amount) || 0);
}


function currentMonth() {
    return new Date().toISOString().slice(0, 7);
}


function currentDate() {
    const date = new Date();
    const offset = date.getTimezoneOffset();

    return new Date(date.getTime() - offset * 60000)
        .toISOString()
        .slice(0, 10);
}


function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]
    );
}


async function apiRequest(endpoint, options = {}) {

    const response = await fetch(
        `${API_URL}${endpoint}`,
        {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(accessToken
                    ? { "Authorization": `Bearer ${accessToken}` }
                    : {}),
                ...options.headers
            }
        }
    );

    const text = await response.text();

    let result = {};

    try {
        result = text ? JSON.parse(text) : {};
    } catch {
        result = {};
    }

    if (!response.ok) {
        throw new Error(
            result.detail || `Request failed: ${response.status}`
        );
    }

    return result;
}


function showMessage(elementId, message, success = true) {

    const element = $(elementId);

    if (!element) return;

    element.textContent = message;

    element.style.color = success
        ? "#22c55e"
        : "#ef4444";

}


// ========================================
// LOAD ALL EXPENSES
// ========================================

async function loadExpenses() {

    try {

        const [expenseData] = await Promise.all([
            apiRequest("/expenses"),
            loadBudget()
        ]);

        expenses = Array.isArray(expenseData)
            ? expenseData
            : [];

        displayExpenses();

        updateDashboard();

        updateInsights();

        updateCharts();

    } catch (error) {

        console.error("Expense loading error:", error);

        showMessage(
            "message",
            "Unable to load expenses: " + error.message,
            false
        );

    }

}


// ========================================
// DISPLAY EXPENSES
// ========================================

function displayExpenses() {

    const list = $("expenseList");

    if (!list) return;

    const search = $("searchInput")?.value
        .toLowerCase() || "";

    const category = $("categoryFilter")?.value || "";

    const month = $("monthFilter")?.value || "";

    const filtered = expenses.filter(expense => {

        const matchesSearch =
            expense.title.toLowerCase().includes(search) ||
            expense.category.toLowerCase().includes(search);

        const matchesCategory =
            !category || expense.category === category;

        const matchesMonth =
            !month || expense.expense_date.startsWith(month);

        return matchesSearch &&
            matchesCategory &&
            matchesMonth;

    });


    if (filtered.length === 0) {

        list.innerHTML = `
            <tr>
                <td colspan="6">
                    No expenses found.
                </td>
            </tr>
        `;

        return;

    }


    list.innerHTML = filtered.map(expense => `

        <tr>

            <td>${escapeHTML(expense.title)}</td>

            <td>${currency(expense.amount)}</td>

            <td>${escapeHTML(expense.category)}</td>

            <td>${escapeHTML(expense.expense_date)}</td>

            <td>${escapeHTML(expense.notes || "-")}</td>

            <td>

                <div class="action-buttons">

    <button class="edit-btn" type="button" onclick="editExpense(${expense.id})">
        Edit
    </button>

    <button class="delete-btn" type="button" onclick="deleteExpense(${expense.id})">
        Delete
    </button>

</div>

            </td>

        </tr>

    `).join("");

}


// ========================================
// ADD / UPDATE EXPENSE
// ========================================

async function saveExpense(event) {

    event.preventDefault();

    const id = $("expenseId").value;

    const expense = {

        title: $("title").value.trim(),
        amount: Number($("amount").value),
        category: $("category").value,
        expense_date: $("expenseDate").value,
        notes: $("notes").value.trim() || null

    };


    if (!expense.title || expense.amount <= 0) {

        showMessage(
            "message",
            "Enter a valid title and amount.",
            false
        );

        return;

    }


    const submitButton = $("submitExpenseBtn");

    const originalText = submitButton
        ? submitButton.innerHTML
        : "";


    try {

        if (submitButton) {

            submitButton.disabled = true;

            submitButton.innerHTML =
    '<span class="spinner"></span> Saving...';

submitButton.style.display = "inline-flex";

await new Promise(resolve =>
    requestAnimationFrame(() =>
        requestAnimationFrame(resolve)
    )
);
        }

        if (id) {

            await apiRequest(`/expenses/${id}`, {
                method: "PUT",
                body: JSON.stringify(expense)
            });

            showMessage(
                "message",
                "Expense updated successfully!"
            );

        } else {

            await apiRequest("/expenses", {
                method: "POST",
                body: JSON.stringify(expense)
            });

            showMessage(
                "message",
                "Expense added successfully!"
            );

        }


        resetExpenseForm();

        await loadExpenses();


    } catch (error) {

        showMessage(
            "message",
            error.message,
            false
        );

    } finally {

        if (submitButton) {

            submitButton.disabled = false;

            submitButton.innerHTML = originalText;

        }

    }

}


// ========================================
// EDIT EXPENSE
// ========================================

function editExpense(id) {

    const expense = expenses.find(
        item => item.id === id
    );

    if (!expense) return;


    $("expenseId").value = expense.id;

    $("title").value = expense.title;

    $("amount").value = expense.amount;

    $("category").value = expense.category;

    $("expenseDate").value = expense.expense_date;

    $("notes").value = expense.notes || "";


    $("expenseFormHeading").textContent =
        "Edit Expense";

    $("submitExpenseBtn").textContent =
        "Update Expense";

    $("cancelEditBtn").classList.remove("hidden");


    $("expenseFormHeading").scrollIntoView({
    behavior: "smooth",
    block: "start"
});

}


// ========================================
// RESET EXPENSE FORM
// ========================================

function resetExpenseForm() {

    $("expenseForm").reset();

    $("expenseId").value = "";

    $("expenseDate").value = currentDate();

    $("expenseFormHeading").textContent =
        "Add New Expense";

    $("submitExpenseBtn").textContent =
        "Add Expense";

    $("cancelEditBtn").style.display = "none";

}


// ========================================
// DELETE EXPENSE
// ========================================

async function deleteExpense(id) {

    if (!confirm("Delete this expense?")) {
        return;
    }

    try {

        await apiRequest(`/expenses/${id}`, {
            method: "DELETE"
        });

        await loadExpenses();

    } catch (error) {

        alert(error.message);

    }

}


// ========================================
// DASHBOARD
// ========================================

function updateDashboard() {

    const total = expenses.reduce(
        (sum, expense) =>
            sum + Number(expense.amount),
        0
    );

    const count = expenses.length;

    const average = count > 0
        ? total / count
        : 0;


    $("totalExpenses").textContent =
        currency(total);

    $("transactionCount").textContent =
        count;

    $("averageExpense").textContent =
        currency(average);

}


// ========================================
// BUDGET MANAGEMENT
// ========================================

async function loadBudget() {

    const month = $("budgetMonth").value ||
        currentMonth();

    try {

        const data = await apiRequest(
            `/budgets/${month}`
        );


        $("displayBudget").textContent =
            currency(data.budget);

        $("displaySpending").textContent =
            currency(data.total_spending);

        $("displayRemaining").textContent =
            currency(data.remaining);

        $("budgetPercentage").textContent =
            `${data.percentage_used}%`;

        $("budgetProgress").style.width =
            `${Math.min(data.percentage_used, 100)}%`;

        $("budgetStatus").textContent =
            data.status;


        if (data.status === "exceeded") {

            $("budgetStatus").style.color =
                "#ef4444";

        } else if (data.status === "warning") {

            $("budgetStatus").style.color =
                "#f59e0b";

        } else {

            $("budgetStatus").style.color =
                "#22c55e";

        }

    } catch (error) {

        console.error("Budget loading error:", error);

    }

}


// ========================================
// SAVE BUDGET
// ========================================

async function saveBudget() {

    const month = $("budgetMonth").value;

    const amount = Number(
        $("budgetAmount").value
    );


    if (!month || amount <= 0) {

        showMessage(
            "budgetMessage",
            "Enter a valid budget.",
            false
        );

        return;

    }


    try {

        await apiRequest("/budgets", {

            method: "POST",

            body: JSON.stringify({
                month: month,
                amount: amount
            })

        });


        showMessage(
            "budgetMessage",
            "Budget saved successfully!"
        );


        $("budgetAmount").value = "";

        await loadBudget();

    } catch (error) {

        showMessage(
            "budgetMessage",
            error.message,
            false
        );

    }

}


// ========================================
// SPENDING INSIGHTS
// ========================================

function updateInsights() {

    if (expenses.length === 0) {

        $("highestCategory").textContent = "-";

        $("highestCategoryAmount").textContent =
            currency(0);

        $("lowestCategory").textContent = "-";

        $("lowestCategoryAmount").textContent =
            currency(0);

        $("dailyAverage").textContent =
            currency(0);

        $("topExpenseTitle").textContent = "-";

        $("topExpense").textContent =
            currency(0);

        $("spendingInsights").textContent =
            "Add expenses to see your insights.";

        return;

    }


    const categories = {};

    expenses.forEach(expense => {

        const category = expense.category;

        categories[category] =
            (categories[category] || 0) +
            Number(expense.amount);

    });


    const sorted = Object.entries(categories)
        .sort((a, b) => b[1] - a[1]);


    const highest = sorted[0];

    const lowest = sorted[sorted.length - 1];


    $("highestCategory").textContent =
        highest[0];

    $("highestCategoryAmount").textContent =
        currency(highest[1]);


    $("lowestCategory").textContent =
        lowest[0];

    $("lowestCategoryAmount").textContent =
        currency(lowest[1]);


    const total = expenses.reduce(
        (sum, item) => sum + Number(item.amount),
        0
    );


    const dailyAverage = total / 30;


    $("dailyAverage").textContent =
        currency(dailyAverage);


    const topExpense = expenses.reduce(
        (max, item) =>
            Number(item.amount) > Number(max.amount)
                ? item
                : max
    );


    $("topExpenseTitle").textContent =
        topExpense.title;

    $("topExpense").textContent =
        currency(topExpense.amount);


    $("spendingInsights").textContent =
        `Your highest spending category is ${highest[0]}. ` +
        `You have spent ${currency(total)} in total.`;

}


// ========================================
// CATEGORY CHART
// ========================================

function updateCharts() {

    if (typeof Chart === "undefined") {

        console.error("Chart.js is not loaded.");

        return;

    }


    const categories = {};


    expenses.forEach(expense => {

        const category = expense.category;

        categories[category] =
            (categories[category] || 0) +
            Number(expense.amount);

    });


    const categoryCanvas = $("categoryChart");

    if (categoryCanvas) {

        if (categoryChart) {
            categoryChart.destroy();
        }


        categoryChart = new Chart(
            categoryCanvas,
            {
                type: "doughnut",

                data: {
                    labels: Object.keys(categories),

                    datasets: [{
                        data: Object.values(categories)
                    }]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false
                }

            }
        );

    }


    // MONTHLY CHART

    const monthly = {};


    expenses.forEach(expense => {

        const month =
            expense.expense_date.slice(0, 7);

        monthly[month] =
            (monthly[month] || 0) +
            Number(expense.amount);

    });


    const monthlyCanvas = $("monthlyChart");

    if (monthlyCanvas) {

        if (monthlyChart) {
            monthlyChart.destroy();
        }


        const labels = Object.keys(monthly).sort();


        monthlyChart = new Chart(
            monthlyCanvas,
            {
                type: "bar",

                data: {
                    labels: labels,

                    datasets: [{
                        label: "Monthly Expenses",

                        data: labels.map(
                            month => monthly[month]
                        ),

                        barThickness: 18,

                        maxBarThickness: 22,

                        categoryPercentage: 0.6,

                        barPercentage: 0.7
                    }]
                },

                options: {
                    responsive: true,

                    maintainAspectRatio: false,

                    scales: {
                        y: {
                            beginAtZero: true
                        }
                    }

                }

            }
        );

    }

}


// ========================================
// SEARCH AND FILTERS
// ========================================

function clearFilters() {

    $("searchInput").value = "";

    $("categoryFilter").value = "";

    $("monthFilter").value = "";

    displayExpenses();

}


// ========================================
// CSV EXPORT
// ========================================

function exportExpenses() {

    if (expenses.length === 0) {

        alert("No expenses available to export.");

        return;

    }


    const rows = [
        [
            "Title",
            "Amount",
            "Category",
            "Date",
            "Notes"
        ],

        ...expenses.map(expense => [
            expense.title,
            expense.amount,
            expense.category,
            expense.expense_date,
            expense.notes || ""
        ])

    ];


    const csv = rows.map(row =>

        row.map(value =>
            `"${String(value).replace(/"/g, '""')}"`
        ).join(",")

    ).join("\n");


    const blob = new Blob(
        [csv],
        { type: "text/csv;charset=utf-8;" }
    );


    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = "smart-expenses.csv";

    link.click();

    URL.revokeObjectURL(url);

}


// ========================================
// LOAD RECURRING EXPENSES
// ========================================

async function loadRecurringExpenses() {

    const list = $("recurringList");

    if (!list) return;


    try {

        list.innerHTML =
            "<p>Loading recurring expenses...</p>";


        recurringExpenses = await apiRequest(
            "/recurring-expenses"
        );


        if (!Array.isArray(recurringExpenses)) {
            recurringExpenses = [];
        }


        list.innerHTML = "";


        if (recurringExpenses.length === 0) {

            list.innerHTML =
                "<p>No recurring expenses found.</p>";

            return;

        }


        recurringExpenses.forEach(expense => {

            const item = document.createElement("div");

            item.className = "recurring-item";


            item.innerHTML = `

                <div>

                    <h3>${escapeHTML(expense.title)}</h3>

                    <p>
                        ${escapeHTML(expense.category)}
                    </p>

                    <p>
                        Day: ${expense.day_of_month}
                    </p>

                    <p>
                        ${currency(expense.amount)}
                    </p>

                </div>

                <button
    class="delete-btn"
    type="button"
    onclick="deleteRecurringExpense(${expense.id})"
>
    Delete
                </button>

            `;

            list.appendChild(item);
        });
    } catch (error) {

        console.error(
            "Recurring expense error:",
            error
        );

        list.innerHTML =
            `<p>Unable to load: ${escapeHTML(error.message)}</p>`;

    }

}


// ========================================
// ADD RECURRING EXPENSE
// ========================================

async function addRecurringExpense(event) {

    event.preventDefault();


    const expense = {

        title: $("recurringTitle").value.trim(),

        amount: Number(
            $("recurringAmount").value
        ),

        category: $("recurringCategory").value,

        day_of_month: Number(
            $("recurringDay").value
        ),

        notes:
            $("recurringNotes").value.trim() || null

    };


    if (
        !expense.title ||
        expense.amount <= 0 ||
        expense.day_of_month < 1 ||
        expense.day_of_month > 31
    ) {

        showMessage(
            "recurringMessage",
            "Enter valid recurring expense details.",
            false
        );

        return;

    }


    try {

        await apiRequest("/recurring-expenses", {

            method: "POST",

            body: JSON.stringify(expense)

        });


        showMessage(
            "recurringMessage",
            "Recurring expense added successfully!"
        );


        $("recurringForm").reset();


        await loadRecurringExpenses();

    } catch (error) {

        showMessage(
            "recurringMessage",
            error.message,
            false
        );

    }

}


// ========================================
// DELETE RECURRING EXPENSE
// ========================================

async function deleteRecurringExpense(id) {

    if (!confirm("Delete this recurring expense?")) {
        return;
    }


    try {

        await apiRequest(
            `/recurring-expenses/${id}`,
            {
                method: "DELETE"
            }
        );


        await loadRecurringExpenses();

    } catch (error) {

        alert(error.message);

    }

}


// ========================================
// INITIALIZE APPLICATION
// ========================================

async function initializeApp() {

    console.log("Smart Expense Tracker started.");


    // DEFAULT VALUES

    if ($("expenseDate")) {
        $("expenseDate").value = currentDate();
    }

    if ($("budgetMonth")) {
    $("budgetMonth").value = currentMonth();
    }
    


      // EXPENSE FORM

    $("expenseForm")?.addEventListener(
        "submit",
        saveExpense
    );


    $("cancelEditBtn")?.addEventListener(
        "click",
        resetExpenseForm
    );


    // BUDGET

    $("saveBudgetBtn")?.addEventListener(
        "click",
        saveBudget
    );


    $("budgetMonth")?.addEventListener(
        "change",
        loadBudget
    );


    // SEARCH AND FILTERS

    $("searchInput")?.addEventListener(
        "input",
        displayExpenses
    );


    $("categoryFilter")?.addEventListener(
        "change",
        displayExpenses
    );


    $("monthFilter")?.addEventListener(
        "change",
        displayExpenses
    );


    $("clearFilters")?.addEventListener(
        "click",
        clearFilters
    );


    // CSV EXPORT

    $("exportBtn")?.addEventListener(
        "click",
        exportExpenses
    );


    // RECURRING EXPENSES

    $("recurringForm")?.addEventListener(
        "submit",
        addRecurringExpense
    );

// LOGOUT BUTTON

$("logoutBtn")?.addEventListener("click", () => {

    localStorage.removeItem("access_token");

    accessToken = null;
    currentUser = null;

    expenses = [];
    recurringExpenses = [];

    $("dashboardSection").style.display = "none";
    $("authSection").style.display = "block";

    $("loginEmail").value = "";
    $("loginPassword").value = "";

    $("loginMessage").textContent = "";

});
  
    // REFRESH BUTTON

$("refreshBtn")?.addEventListener("click", async () => {

    try {

        await loadExpenses();
        await loadRecurringExpenses();

        console.log("Dashboard refreshed successfully.");

    } catch (error) {

        console.error("Refresh failed:", error);

        alert("Unable to refresh dashboard. Please try again.");

    }

});


    // INITIAL DATA LOADING

if (accessToken) {

    try {

        const data = await apiRequest("/me");

        currentUser = data.user;

        $("authSection").style.display = "none";
        $("dashboardSection").style.display = "block";

        await loadExpenses();
        await loadRecurringExpenses();

    } catch (error) {

        localStorage.removeItem("access_token");

        accessToken = null;
        currentUser = null;

        $("authSection").style.display = "block";
        $("dashboardSection").style.display = "none";

    }

} else {

    $("authSection").style.display = "block";
    $("dashboardSection").style.display = "none";

}

    console.log("Dashboard initialization completed.");

}

// ========================================
// USER AUTHENTICATION
// ========================================

async function loginUser() {

    const email = $("loginEmail").value;
    const password = $("loginPassword").value;

    try {

        const response = await fetch(`${API_URL}/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Login failed");
        }

        accessToken = data.access_token;

        currentUser = data.user;

        localStorage.setItem("access_token", accessToken);

        $("authSection").style.display = "none";
$("dashboardSection").style.display = "block";

await loadExpenses();
await loadRecurringExpenses();

$("loginMessage").textContent = "Login successful!";

    } catch (error) {

        $("loginMessage").textContent = error.message;

    }

}


// USER REGISTRATION

async function registerUser() {

    const username = $("registerUsername").value;
    const email = $("registerEmail").value;
    const password = $("registerPassword").value;

    try {

        const response = await fetch(`${API_URL}/register`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                username: username,
                email: email,
                password: password
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Registration failed");
        }

        $("registerMessage").textContent =
            "Registration successful! Please login.";

        $("loginForm").style.display = "block";
        $("registerForm").style.display = "none";

    } catch (error) {

        $("registerMessage").textContent = error.message;

    }

}

// AUTHENTICATION BUTTONS

$("loginBtn")?.addEventListener("click", loginUser);

$("registerBtn")?.addEventListener("click", registerUser);


// SHOW REGISTRATION FORM

$("showRegister")?.addEventListener("click", (event) => {
    event.preventDefault();

    $("loginForm").style.display = "none";
    $("registerForm").style.display = "block";
});


// SHOW LOGIN FORM

$("showLogin")?.addEventListener("click", (event) => {
    event.preventDefault();

    $("registerForm").style.display = "none";
    $("loginForm").style.display = "block";
});

// ========================================
// START APPLICATION
// ========================================

document.addEventListener(
    "DOMContentLoaded",
    initializeApp
);