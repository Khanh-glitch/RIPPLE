// Runs before the packed game is parsed, without starting audio or the renderer.
(() => {
  const cover = document.getElementById("boot"),
    shell = document.getElementById("shell"),
    track = document.getElementById("boot-progress"),
    caption = document.getElementById("boot-caption"),
    retry = document.getElementById("boot-retry");
  let state = "loading";
  const failure = () => {
    if (state !== "loading") return;
    state = "error";
    cover.dataset.state = state;
    caption.textContent = "The pond couldn't open — please try again";
    track.removeAttribute("aria-valuenow");
    retry.hidden = false;
  };
  retry.addEventListener("click", () => location.reload());
  window.addEventListener("error", failure);
  window.RIPPLE_BOOT = {
    step(value, text) {
      if (state !== "loading") return;
      cover.style.setProperty("--boot-progress", value / 4);
      track.setAttribute("aria-valuenow", value);
      track.setAttribute("aria-valuetext", text);
      caption.textContent = text;
    },
    start(run) {
      // Give the loading artwork one painted frame before synchronous setup.
      requestAnimationFrame(() => setTimeout(() => {
        try { run(); } catch (error) { failure(); console.error(error); }
      }, 0));
    },
    finish() {
      if (state !== "loading") return;
      state = "leaving";
      cover.dataset.state = state;
      shell.inert = false;
      shell.removeAttribute("aria-hidden");
      shell.removeAttribute("aria-busy");
      window.removeEventListener("error", failure);
      const remove = () => {
        cover.remove();
        delete window.RIPPLE_BOOT;
      };
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) remove();
      else {
        cover.addEventListener("transitionend", remove, { once: true });
        setTimeout(remove, 350);
      }
    },
    fail: failure,
  };
})();
