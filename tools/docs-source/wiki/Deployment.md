# Deployment

## Local desktop

Install [Node.js 22.13+](https://nodejs.org/en/download/) and open the launcher matching your OS. On Linux and macOS the file needs execute permission. If your unzip utility removed it, use `sh Launch-BenchNext.command`. Alternatively use `npm start` and visit [localhost](http://127.0.0.1:3210). Stop BenchNext by closing the launcher or interrupting it normally.

The local server defaults to `127.0.0.1` and will refuse unexpected browser origins. Set `BENCH_PORT` before startup to change the port. To activate an issuer-signed license, set `BENCH_LICENSE_PUBLIC_KEY_FILE` to the issuer public key's absolute path before launching.

## A dedicated HTTPS domain

These steps assume a Linux server with Docker and Docker Compose, and a domain that points to it. BenchNext runs one Node service behind Caddy and uses a persistent Docker volume.

1. Copy `.env.example` to `.env`. Set `BENCH_DOMAIN` to the dedicated hostname, such as `bench.example.com`. Use a random setup token with at least 24 characters. For example, generate one with `openssl rand -hex 24`. Keep the token private.
2. Allow ports 80 and 443 for Caddy and run `docker compose up -d --build`. Caddy provisions HTTPS for a DNS name accessible for certificate validation.
3. Open the domain, set up the workspace with the private token and select the correct license type. The application uses a single authenticated workspace and password.
4. If you are selling commercial licenses, copy the issuer's public key into the app volume. Run the following with the public key in the project directory, then set `BENCH_LICENSE_PUBLIC_KEY_FILE=/app/data/issuer-public.pem` in `.env` and recreate the app.

```sh
docker compose exec -T app sh -c 'umask 077; cat > /app/data/issuer-public.pem' < issuer-public.pem
docker compose up -d app
```

Set `BENCH_OLLAMA_ORIGIN` to an operator-approved service origin when needed. Keep the app port private behind the HTTPS proxy. Use a distinct domain, not a subpath. For a bare Node installation with a trusted HTTPS reverse proxy, set `BENCH_HOST` to the bind address, `BENCH_ORIGIN` to the exact public HTTPS origin and `BENCH_SETUP_TOKEN` to the private token. Run as a dedicated OS user with a persistent `BENCH_DATA_DIR`.

## Operational checks

Visit the public domain with a real browser and verify sign-in, a test record, the resulting plan and the expected license expiry. `/healthz` reports basic server readiness. `docker compose logs app proxy` shows startup errors. A host-level HTTPS certificate, a supported runtime and persistent storage are required for the documented hosted setup.

## Back up and restore

Stop the app before copying the data directory so the SQLite database is consistent. Copy the entire directory, including SQLite files, `vault.key` and the issuer public key if present. Restrict access because the backup contains business data and encrypted AI credentials. Keep the issuer private key out of application backups.

For the Compose volume, stop the app and stream the archive using a one-off container, then restart.

```sh
docker compose stop app
docker compose run --rm --no-deps -T app tar -czf - -C /app/data . > benchnext-data.tgz
docker compose start app
```

To validate a backup, restore it into an empty, private test volume under the same container UID, start an isolated instance and verify workspace sign-in, a known batch and the expected license. Do not extract a backup over an active workspace. Back up the app configuration separately, and keep cloud-provider or DNS credentials outside the project.
