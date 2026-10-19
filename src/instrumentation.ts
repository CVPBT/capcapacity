// Corre no arranque do servidor Node (não no build).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { requireServerEnv } = await import("./env");
    requireServerEnv();
  }
}
