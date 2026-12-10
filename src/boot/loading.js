// Runs before the packed game is parsed, without starting audio or the renderer.
(() => {
  const cover = document.getElementById("boot"),
    shell = document.getElementById("root"),
    track = document.getElementById("boot-progress"),
    caption = document.getElementById("boot-caption"),
    retry = document.getElementById("boot-retry");
  let state = "loading";
  const vi = (() => { try { const l = JSON.parse(localStorage.getItem("ripple.revision3.save.v1") || "null")?.settings?.lang; if (l) return l === "vi"; } catch {} return navigator.language.toLowerCase().startsWith("vi"); })();
  if (vi) { caption.textContent = "Đang mở mặt hồ"; retry.textContent = "Thử lại"; track.setAttribute("aria-valuetext", caption.textContent); }
  const failure = () => {
    if (state !== "loading") return;
    state = "error";
    cover.dataset.state = state;
    caption.textContent = vi ? "Không thể mở mặt hồ — hãy thử lại" : "The pond couldn't open — please try again";
    track.removeAttribute("aria-valuenow");
    retry.hidden = false;
  };
  retry.addEventListener("click", () => location.reload());
  window.addEventListener("error", failure);
  window.addEventListener("unhandledrejection", failure);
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
      window.removeEventListener("unhandledrejection", failure);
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
