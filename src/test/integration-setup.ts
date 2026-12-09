import "dotenv/config";

// Falha cedo e com uma mensagem útil em vez de deixar o Prisma rebentar.
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL não definida. Copie `.env.example` para `.env` e arranque a base de dados com `docker compose up -d db`.",
  );
}
