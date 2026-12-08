import os
import socket
import time

import psycopg2
from flask import Flask, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

app = Flask(__name__)
app.secret_key = os.environ["SECRET_KEY"]  # sama di semua replika supaya session tetap valid lewat load balancer


def db():
    return psycopg2.connect(
        host=os.environ["DB_HOST"],
        dbname=os.environ["DB_NAME"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
    )


def init_db():
    for _ in range(30):  # tunggu database siap
        try:
            with db() as conn, conn.cursor() as cur:
                cur.execute(
                    "CREATE TABLE IF NOT EXISTS users ("
                    "id SERIAL PRIMARY KEY, "
                    "username VARCHAR(50) UNIQUE NOT NULL, "
                    "password VARCHAR(255) NOT NULL)"
                )
            return
        except psycopg2.OperationalError:
            time.sleep(1)
    raise RuntimeError("database tidak bisa dihubungi")


@app.context_processor
def inject_server():
    return {"server": socket.gethostname()}


@app.route("/")
def index():
    return redirect(url_for("dashboard" if "username" in session else "login"))


@app.route("/register", methods=["GET", "POST"])
def register():
    error = None
    if request.method == "POST":
        username = request.form["username"].strip()
        password = request.form["password"]
        if not username or not password:
            error = "Username dan password wajib diisi"
        elif password != request.form["confirm_password"]:
            error = "Password dan confirm password tidak sama"
        else:
            try:
                with db() as conn, conn.cursor() as cur:
                    cur.execute(
                        "INSERT INTO users (username, password) VALUES (%s, %s)",
                        (username, generate_password_hash(password)),
                    )
                return redirect(url_for("login", registered=1))
            except psycopg2.errors.UniqueViolation:
                error = "Username sudah dipakai"
    return render_template("register.html", error=error)


@app.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        with db() as conn, conn.cursor() as cur:
            cur.execute("SELECT password FROM users WHERE username = %s", (request.form["username"],))
            row = cur.fetchone()
        if row and check_password_hash(row[0], request.form["password"]):
            session["username"] = request.form["username"]
            return redirect(url_for("dashboard"))
        error = "Username atau password salah"
    return render_template("login.html", error=error, registered=request.args.get("registered"))


@app.route("/dashboard")
def dashboard():
    if "username" not in session:
        return redirect(url_for("login"))
    return render_template("dashboard.html", username=session["username"])


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


init_db()
