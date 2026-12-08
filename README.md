# AFL-2 Microservice: Login & Register

Aplikasi web sederhana (register, login, dashboard) yang dijalankan sebagai microservice dengan Docker.

| Service | Image | Keterangan |
|---|---|---|
| `loadbalancer` | `afl2-loadbalancer:1.0` (build dari `nginx/Dockerfile`) | NGINX, round-robin ke 3 replika web, port host 8000 |
| `web` (3 replika) | `afl2-web:1.0` (build dari `web/Dockerfile`) | Node.js (Express), port 3000 |
| `db` | `postgres:16-alpine` | Data di volume `db_data` |

Semua service terhubung ke network `afl2-network`.

## Menjalankan

```bash
docker compose up -d --build
```

Buka http://localhost:8000. Footer setiap halaman menunjukkan container web yang melayani request.

## Menghentikan

```bash
docker compose down      # data tetap tersimpan di volume
docker compose down -v   # hapus juga volume (data hilang)
```
