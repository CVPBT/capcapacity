/* CapCapacity — website institucional
   Comportamento mínimo: ligações para a plataforma, ano do rodapé e menu móvel. */

(() => {
  // Em desenvolvimento, aponta para a app local. Em produção, para o site principal.
  const isLocal =
    location.protocol === "file:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1";

  const appBase = isLocal
    ? "http://localhost:3000"
    : "https://app.capcapacity.tech";

  for (const link of document.querySelectorAll("[data-app-link]")) {
    link.href = appBase + (link.dataset.appLink || "/");
  }

  // Ano atual no rodapé.
  const year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());

  // Fecha o menu móvel depois de escolher uma secção.
  const mobileNav = document.querySelector(".mobile-nav");
  if (mobileNav) {
    mobileNav.addEventListener("click", (event) => {
      if (event.target.closest("a")) mobileNav.open = false;
    });
  }
})();
