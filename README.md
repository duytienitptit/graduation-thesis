# FaxTech – custom-printed shirts with AI and real designers

A website for ordering custom-printed shirts. Customers design a shirt with AI image generation or ask a real designer, who gets the job through Telegram. A manager phones each customer to confirm the order (there is no online payment), then hands it to the print workshop.

Graduation thesis project. The code is a pnpm workspace:

- `apps/api`: NestJS API with Prisma (PostgreSQL), BullMQ (Redis), Socket.IO and a Telegram bot
- `apps/web`: Next.js web app
- `e2e`: Playwright end-to-end tests
- `docs`: design documents

## What you need

- [Node.js](https://nodejs.org) 24 (the version the project is developed on)
- pnpm: run `corepack enable` once and Node picks the pnpm version set in `package.json`
- [Docker Desktop](https://www.docker.com/products/docker-desktop), running
- Git
- On Windows: run the commands in Git Bash or WSL, not PowerShell, because `pnpm dev` runs a bash script

Docker runs PostgreSQL, Redis and MinIO. They need ports 5433, 6379, 9000 and 9001 to be free, and the app needs 3000 and 4000.

## Run it

```bash
git clone https://github.com/duytienitptit/graduation-thesis.git
cd graduation-thesis
pnpm install
pnpm dev
```

`pnpm dev` does everything on its own:

1. creates `.env` from `.env.example` if there is none;
2. starts PostgreSQL, Redis and MinIO with Docker Compose;
3. applies the database migrations and adds sample data;
4. starts the API on <http://localhost:4000> and the web app on <http://localhost:3000>.

Open <http://localhost:3000>. To check the services, open <http://localhost:4000/health>.

Stop with `Ctrl+C`. Stop the Docker services with `pnpm services:down` (your data stays in Docker volumes).

## Sample accounts

All sample accounts use the password `Demo@123456`.

| Email | Role | Lands on |
|---|---|---|
| `khach@example.test` | Customer | home page |
| `designer@example.test` | Designer | `/designer` |
| `designer2@example.test` | Designer | `/designer` |
| `quanli@example.test` | Admin (manager) | `/admin` |
| `xuong@example.test` | Workshop | `/workshop` |

The sample data also adds 3 products: printed shirt, football shirt and volleyball shirt.

## Optional: real AI images and the Telegram bot

By default `IMAGE_PROVIDER=fake`. It makes coloured placeholder images and costs nothing. To use real AI images, edit `.env`:

```
IMAGE_PROVIDER=nano-banana
GEMINI_API_KEY=<your Google AI Studio key, with billing on>
```

Each image costs money (about 0.067 USD).

To run the Telegram bot, create a bot with @BotFather and set:

```
TELEGRAM_ENABLED=true
TELEGRAM_BOT_TOKEN=<token>
```

Only one running copy can use a bot token at a time, so each person needs their own bot.

Restart `pnpm dev` after changing `.env`.

## Useful commands

| Command | What it does |
|---|---|
| `pnpm dev` | Start everything |
| `pnpm services:up` / `pnpm services:down` | Start / stop PostgreSQL, Redis and MinIO |
| `pnpm db:seed` | Add the sample data again (never overwrites existing products) |
| `pnpm test` | API tests (needs the services up) |
| `pnpm test:e2e` | Browser tests on ports 4100 and 3100; run `pnpm exec playwright install chromium` once first |
| `pnpm build` | Build the API and web app |

## Troubleshooting

- **"Docker is not running"**: start Docker Desktop, wait until it is ready, then run `pnpm dev` again.
- **Port already in use** (for example a Redis already on 6379): stop the other program, or change the port in `docker-compose.yml` and the matching URL in `.env`.
- **Prisma errors such as "Cannot find module ... generated/prisma"**: run `pnpm --filter api prisma:generate`.
- **The web page cannot reach the API**: check that `NEXT_PUBLIC_API_URL` and `WEB_ORIGIN` in `.env` match the ports you use, then restart `pnpm dev`.
- **Start the database from scratch**: run `docker compose down -v` (this deletes all local data), then `pnpm dev`.
