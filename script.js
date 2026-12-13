// FinTrack Dashboard: DOM, events, localStorage, canvas chart, CSV export
const CATEGORIES = ["Food", "Travel", "Shopping", "Bills", "Education", "Salary", "Other"];
const COLORS = ["#ef4444", "#f59e0b", "#8b5cf6", "#3b82f6", "#10b981", "#14b8a6", "#6b7280"];
const $ = id => document.getElementById(id);

let transactions = loadTransactions();

function loadTransactions() {
  try {
    return JSON.parse(localStorage.getItem("transactions")) || [];
  } catch (e) {
    return [];
  }
}

function saveTransactions() {
  localStorage.setItem("transactions", JSON.stringify(transactions));
}

function money(n) {
  return "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ---------- Setup ----------
CATEGORIES.forEach(c => {
  const opt = document.createElement("option");
  opt.value = c;
  opt.textContent = c;
  $("category").appendChild(opt);
});
$("date").value = new Date().toISOString().slice(0, 10);

if (localStorage.getItem("theme") === "dark") {
  document.body.classList.add("dark");
  $("theme-btn").textContent = "Light mode";
}

// ---------- Actions ----------
function addTransaction(tx) {
  transactions.push(tx);
  saveTransactions();
  render();
}

function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveTransactions();
  render();
}

// ---------- Rendering ----------
function render() {
  renderSummary();
  renderChart();
  renderList();
}

function renderSummary() {
  const income = transactions.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const expense = transactions.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
  $("income").textContent = money(income);
  $("expense").textContent = money(expense);
  $("balance").textContent = money(income - expense);
}

function renderList() {
  const list = $("list");
  list.innerHTML = "";
  const q = $("search").value.trim().toLowerCase();
  const filter = $("filter").value;

  const visible = transactions
    .filter(t => filter === "all" || t.type === filter)
    .filter(t => t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  if (visible.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "No transactions found.";
    list.appendChild(li);
    return;
  }

  visible.forEach(t => {
    const li = document.createElement("li");
    li.className = "tx " + t.type;

    const info = document.createElement("div");
    info.className = "info";
    const title = document.createElement("div");
    title.textContent = t.title;
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = t.category + " · " + t.date;
    info.append(title, meta);

    const amt = document.createElement("span");
    amt.className = "amt";
    amt.textContent = (t.type === "income" ? "+" : "-") + money(t.amount);

    const del = document.createElement("button");
    del.className = "del";
    del.textContent = "\u00d7";
    del.setAttribute("aria-label", "Delete transaction");
    del.addEventListener("click", () => deleteTransaction(t.id));

    li.append(info, amt, del);
    list.appendChild(li);
  });
}

function renderChart() {
  const canvas = $("chart");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const style = getComputedStyle(document.body);

  // total expenses per category
  const totals = {};
  transactions.filter(t => t.type === "expense").forEach(t => {
    totals[t.category] = (totals[t.category] || 0) + t.amount;
  });
  const entries = Object.entries(totals);
  const sum = entries.reduce((s, e) => s + e[1], 0);

  const legend = $("legend");
  legend.innerHTML = "";

  const cx = 150, cy = 150, outer = 120, inner = 72;
  ctx.textAlign = "center";

  if (sum === 0) {
    ctx.fillStyle = style.getPropertyValue("--muted");
    ctx.font = "16px Segoe UI";
    ctx.fillText("No expenses yet", cx, cy);
    return;
  }

  let start = -Math.PI / 2;
  entries.forEach(([cat, value]) => {
    const angle = (value / sum) * Math.PI * 2;
    const color = COLORS[CATEGORIES.indexOf(cat)];

    ctx.beginPath();
    ctx.arc(cx, cy, outer, start, start + angle);
    ctx.arc(cx, cy, inner, start + angle, start, true);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    start += angle;

    const li = document.createElement("li");
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = color;
    const label = document.createElement("span");
    label.textContent = cat + ": " + money(value) + " (" + Math.round((value / sum) * 100) + "%)";
    li.append(dot, label);
    legend.appendChild(li);
  });

  ctx.fillStyle = style.getPropertyValue("--text");
  ctx.font = "bold 16px Segoe UI";
  ctx.fillText(money(sum), cx, cy + 6);
}

// ---------- Events ----------
$("tx-form").addEventListener("submit", e => {
  e.preventDefault();
  const title = $("title").value.trim();
  const amount = parseFloat($("amount").value);

  if (title.length < 2) {
    $("error").textContent = "Title must be at least 2 characters.";
    return;
  }
  if (isNaN(amount) || amount <= 0) {
    $("error").textContent = "Enter an amount greater than 0.";
    return;
  }
  $("error").textContent = "";

  addTransaction({
    id: Date.now(),
    title: title,
    amount: amount,
    type: $("type").value,
    category: $("category").value,
    date: $("date").value
  });
  $("title").value = "";
  $("amount").value = "";
  $("title").focus();
});

$("search").addEventListener("input", renderList);
$("filter").addEventListener("change", renderList);

$("theme-btn").addEventListener("click", () => {
  const dark = document.body.classList.toggle("dark");
  localStorage.setItem("theme", dark ? "dark" : "light");
  $("theme-btn").textContent = dark ? "Light mode" : "Dark mode";
  renderChart();
});

$("export-btn").addEventListener("click", () => {
  if (transactions.length === 0) {
    $("error").textContent = "Nothing to export yet.";
    return;
  }
  const rows = [["Date", "Title", "Type", "Category", "Amount"]];
  transactions.forEach(t => rows.push([t.date, t.title, t.type, t.category, t.amount]));
  const csv = rows
    .map(r => r.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(","))
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "transactions.csv";
  a.click();
  URL.revokeObjectURL(url);
});

render();