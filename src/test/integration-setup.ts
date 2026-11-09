import "dotenv/config";

// Falha cedo e com uma mensagem útil em vez de deixar o Prisma rebentar.
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL não definida. Copia `.env.example` para `.env` e arranca a base de dados com `docker compose up -d db`.",
  );
}
