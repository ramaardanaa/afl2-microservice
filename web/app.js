const express = require("express");
const cookieSession = require("cookie-session");
const bcrypt = require("bcryptjs");
const { Pool } = require("pg");
const os = require("os");

const pool = new Pool({
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

const app = express();
app.use(express.urlencoded({ extended: false }));
// Session disimpan di cookie yang ditandatangani SECRET_KEY.
// SECRET_KEY sama di semua replika, jadi session tetap valid walau request pindah container.
app.use(cookieSession({ name: "session", keys: [process.env.SECRET_KEY] }));

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const input = (name, label, type = "text") => `
  <label class="block mb-4">
    <span class="text-sm font-medium text-slate-700">${label}</span>
    <input name="${name}" type="${type}" required
      class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200">
  </label>`;

const alert = (msg, color) =>
  msg ? `<p class="mb-4 rounded-lg bg-${color}-50 px-3 py-2 text-sm text-${color}-700">${escapeHtml(msg)}</p>` : "";

const page = (title, content) => `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
</head>
<body class="min-h-screen bg-slate-100 flex items-center justify-center p-4">
  <main class="w-full max-w-sm">
    <div class="rounded-2xl bg-white p-8 shadow-lg">
      <h1 class="mb-6 text-2xl font-bold text-slate-800">${title}</h1>
      ${content}
    </div>
    <p class="mt-4 text-center text-xs text-slate-500">
      Dilayani oleh container: <span class="font-mono font-semibold text-slate-700">${os.hostname()}</span>
    </p>
  </main>
</body>
</html>`;

const button = (text) =>
  `<button class="w-full rounded-lg bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700">${text}</button>`;

app.get("/", (req, res) => res.redirect(req.session.username ? "/dashboard" : "/login"));

const registerPage = (error = "") =>
  page("Register", `
    ${alert(error, "red")}
    <form method="post" action="/register">
      ${input("username", "Username")}
      ${input("password", "Password", "password")}
      ${input("confirm_password", "Confirm Password", "password")}
      ${button("Register")}
    </form>
    <p class="mt-4 text-center text-sm text-slate-600">Sudah punya akun? <a href="/login" class="text-blue-600 hover:underline">Login</a></p>`);

app.get("/register", (req, res) => res.send(registerPage()));

app.post("/register", async (req, res) => {
  const username = (req.body.username || "").trim();
  const { password, confirm_password } = req.body;
  if (!username || !password) return res.send(registerPage("Username dan password wajib diisi"));
  if (password !== confirm_password) return res.send(registerPage("Password dan confirm password tidak sama"));
  try {
    await pool.query("INSERT INTO users (username, password) VALUES ($1, $2)", [username, await bcrypt.hash(password, 10)]);
    res.redirect("/login?registered=1");
  } catch (err) {
    if (err.code === "23505") return res.send(registerPage("Username sudah dipakai")); // unique_violation
    throw err;
  }
});

const loginPage = (error = "", success = "") =>
  page("Login", `
    ${alert(success, "green")}
    ${alert(error, "red")}
    <form method="post" action="/login">
      ${input("username", "Username")}
      ${input("password", "Password", "password")}
      ${button("Login")}
    </form>
    <p class="mt-4 text-center text-sm text-slate-600">Belum punya akun? <a href="/register" class="text-blue-600 hover:underline">Register</a></p>`);

app.get("/login", (req, res) =>
  res.send(loginPage("", req.query.registered ? "Register berhasil, silakan login." : "")));

app.post("/login", async (req, res) => {
  const { rows } = await pool.query("SELECT password FROM users WHERE username = $1", [req.body.username]);
  if (rows.length && (await bcrypt.compare(req.body.password || "", rows[0].password))) {
    req.session.username = req.body.username;
    return res.redirect("/dashboard");
  }
  res.send(loginPage("Username atau password salah"));
});

app.get("/dashboard", (req, res) => {
  if (!req.session.username) return res.redirect("/login");
  res.send(page("Dashboard", `
    <p class="text-slate-600">Selamat datang,</p>
    <p class="mb-6 text-3xl font-bold text-blue-600">${escapeHtml(req.session.username)}</p>
    <a href="/logout" class="block w-full rounded-lg bg-slate-200 py-2 text-center font-semibold text-slate-700 hover:bg-slate-300">Logout</a>`));
});

app.get("/logout", (req, res) => {
  req.session = null;
  res.redirect("/login");
});

async function initDb() {
  for (let i = 0; i < 30; i++) { // tunggu database siap
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL)`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  throw new Error("database tidak bisa dihubungi");
}

initDb().then(() => app.listen(3000, () => console.log(`web ${os.hostname()} listening on :3000`)));
