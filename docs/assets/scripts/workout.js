(() => {
  const modal = document.querySelector("[data-media-modal]");
  if (!modal) return;

  const frame = modal.querySelector("[data-media-frame]");
  const title = modal.querySelector("[data-media-title]");
  const kind = modal.querySelector("[data-media-kind]");
  const source = modal.querySelector("[data-media-source]");
  const prevButton = modal.querySelector("[data-media-prev]");
  const nextButton = modal.querySelector("[data-media-next]");
  const closeButtons = modal.querySelectorAll("[data-close-media]");

  const labels = {
    generated: "Generated visual guide",
    real: "Real-life reference image",
    video: "Video guide",
  };

  let activeItems = [];
  let activeIndex = 0;

  function renderCurrent() {
    const item = activeItems[activeIndex];
    if (!item) return;

    frame.innerHTML = "";

    if (item.type === "video") {
      const iframe = document.createElement("iframe");
      iframe.src = item.src;
      iframe.title = item.title;
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      iframe.allowFullscreen = true;
      iframe.className = "media-modal-video";
      frame.appendChild(iframe);
    } else {
      const image = document.createElement("img");
      image.src = item.src;
      image.alt = item.title;
      image.className = "media-modal-image";
      image.referrerPolicy = "no-referrer";
      frame.appendChild(image);
    }

    title.textContent = item.title;
    kind.textContent = labels[item.kind] || "Exercise media";
    source.href = item.source_url;
    source.textContent = item.source_label || "Open source";
  }

  function openMedia(items, index) {
    activeItems = items;
    activeIndex = index;
    modal.hidden = false;
    document.body.classList.add("modal-open");
    renderCurrent();
  }

  function closeMedia() {
    modal.hidden = true;
    document.body.classList.remove("modal-open");
    frame.innerHTML = "";
    activeItems = [];
    activeIndex = 0;
  }

  function move(delta) {
    if (!activeItems.length) return;
    activeIndex = (activeIndex + delta + activeItems.length) % activeItems.length;
    renderCurrent();
  }

  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-open-media]");
    if (trigger) {
      const card = trigger.closest(".exercise-card");
      if (!card) return;
      const items = JSON.parse(card.dataset.mediaItems || "[]");
      const index = Number(trigger.dataset.openMedia || 0);
      openMedia(items, index);
      return;
    }
  });

  prevButton.addEventListener("click", () => move(-1));
  nextButton.addEventListener("click", () => move(1));
  closeButtons.forEach((button) => button.addEventListener("click", closeMedia));

  document.addEventListener("keydown", (event) => {
    if (modal.hidden) return;
    if (event.key === "Escape") closeMedia();
    if (event.key === "ArrowLeft") move(-1);
    if (event.key === "ArrowRight") move(1);
  });
})();
