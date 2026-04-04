(() => {
  const nav = document.querySelector("[data-mobile-nav]");
  if (!nav) return;

  const toggle = nav.querySelector("[data-nav-toggle]");
  const cluster = nav.querySelector("[data-nav-cluster]");
  if (!toggle || !cluster) return;

  const mobileQuery = window.matchMedia("(max-width: 760px)");

  function isMobile() {
    return mobileQuery.matches;
  }

  function setExpanded(expanded) {
    const open = !!expanded && isMobile();
    nav.classList.toggle("menu-open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    cluster.setAttribute("aria-hidden", open ? "false" : "true");
  }

  function closeMenu() {
    setExpanded(false);
  }

  function syncLayout() {
    if (!isMobile()) {
      nav.classList.remove("menu-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open navigation menu");
      cluster.setAttribute("aria-hidden", "false");
      return;
    }

    cluster.setAttribute("aria-hidden", nav.classList.contains("menu-open") ? "false" : "true");
  }

  toggle.addEventListener("click", () => {
    setExpanded(!nav.classList.contains("menu-open"));
  });

  nav.addEventListener("click", (event) => {
    if (!isMobile()) return;
    if (event.target.closest(".nav-links a") || event.target.closest(".auth-logout")) {
      closeMenu();
    }
  });

  document.addEventListener("click", (event) => {
    if (!isMobile() || !nav.classList.contains("menu-open")) return;
    if (!nav.contains(event.target)) closeMenu();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  if (typeof mobileQuery.addEventListener === "function") {
    mobileQuery.addEventListener("change", syncLayout);
  } else if (typeof mobileQuery.addListener === "function") {
    mobileQuery.addListener(syncLayout);
  }

  syncLayout();
})();
