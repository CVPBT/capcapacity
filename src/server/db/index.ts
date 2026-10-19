import "server-only";

// Ponto de entrada para código de aplicação (Server Components, route handlers,
// serviços). Usa o guard `server-only` para impedir import em Client Components.
// O CLI do Better Auth e o seed importam diretamente `./client`.
export { getPrisma } from "./client";
