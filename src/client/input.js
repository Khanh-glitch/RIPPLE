/* View-only pointer gesture for the native tray. The caller owns actual placement. */
function installToyDrag({
  root,
  ui,
  canvas,
  world,
  renderer,
  enabled,
  drop,
  asset,
  translate,
  objects,
}) {
  const preview = document.createElement("div");
  preview.className = "drag-preview";
  preview.hidden = true;
  preview.setAttribute("aria-hidden", "true");
  preview.innerHTML =
    '<span class="drag-target"></span><span class="drag-stem"></span><img class="drag-model" alt="" draggable="false"><span class="drag-message"></span>';
  root.append(preview);
  const image = preview.querySelector("img"),
    message = preview.querySelector(".drag-message");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let held = null,
    suppressed = null;

  function stop(suppress = false) {
    if (!held) return;
    const { source, id } = held;
    held = null;
    preview.hidden = true;
    preview.removeAttribute("data-mesh");
    preview.removeAttribute("data-native");
    source.classList.remove("drag-source");
    if (suppress) suppressed = { source, id, when: performance.now() };
    if (source.hasPointerCapture(id)) source.releasePointerCapture(id);
  }
  const cancel = () => stop(true);

  // One shared screen-space aim point drives the reticle, model and committed drop.
  function aimAt(x, y) {
    const box = canvas.getBoundingClientRect(),
      px = x - box.left,
      py = y - box.top;
    const side = Math.tanh((box.width / 2 - px) / 80);
    const ax = Math.max(
      12,
      Math.min(box.width - 12, px + side * (held.touch ? 42 : 32)),
    );
    const ay = Math.max(
      12,
      Math.min(box.height - 12, py - (held.touch ? 18 : 12)),
    );
    return {
      x: box.left + ax,
      y: box.top + ay,
      lift: Math.min(held.touch ? 88 : 74, Math.max(0, ay - 26)),
    };
  }
  function candidate(x, y) {
    if (document.elementFromPoint(x, y) !== canvas) return null;
    const aim = aimAt(x, y),
      p = renderer().unproject(aim.x, aim.y),
      w = world(),
      kind = held.kind;
    return w.canDrop(p.x, p.z) &&
      w.lv.objects.includes(kind) &&
      w.coins >= objects[kind].cost
      ? { ...p, aim }
      : null;
  }
  function positionPreview(x, y) {
    const rect = root.getBoundingClientRect(),
      aim = aimAt(x, y),
      px = aim.x - rect.left,
      py = aim.y - rect.top;
    const dx = 0,
      lift = aim.lift;
    held.x = x;
    held.y = y;
    held.valid = !!candidate(x, y);
    if (!held.valid) held.rendered = null;
    preview.style.transform = `translate3d(${px}px,${py}px,0)`;
    preview.style.setProperty("--dx", dx + "px");
    preview.style.setProperty("--dy", -lift + "px");
    preview.dataset.valid = String(held.valid);
    message.textContent = held.valid
      ? translate("Release to place", "Thả để đặt")
      : translate("Cannot place here", "Không đặt được ở đây");
  }

  window.addEventListener(
    "pointerdown",
    (e) => {
      // The next physical press cannot be the compatibility click from our last drag.
      if (suppressed?.id === e.pointerId || e.isPrimary) suppressed = null;
      if (held || !e.isPrimary || e.button !== 0 || !enabled()) return;
      const source = e.target.closest?.('.trayitem[data-action^="arm:"]');
      if (!source || !ui.contains(source) || source.disabled) return;
      held = {
        id: e.pointerId,
        source,
        kind: source.dataset.action.slice(4),
        startX: e.clientX,
        startY: e.clientY,
        touch: e.pointerType !== "mouse",
        active: false,
        world: world(),
      };
    },
    { capture: true, passive: true },
  );
  window.addEventListener(
    "pointermove",
    (e) => {
      if (!held || held.id !== e.pointerId) return;
      if (!e.buttons || !enabled() || held.world !== world()) return cancel();
      if (!held.active) {
        if (
          Math.hypot(e.clientX - held.startX, e.clientY - held.startY) <
          (held.touch ? 9 : 6)
        )
          return;
        try {
          held.source.setPointerCapture(e.pointerId);
        } catch {
          return cancel();
        }
        held.active = true;
        held.source.classList.add("drag-source");
        image.src = asset(held.kind);
        preview.hidden = false;
      }
      positionPreview(e.clientX, e.clientY);
    },
    { passive: true },
  );
  window.addEventListener("pointerup", (e) => {
    const h = held;
    if (!h || h.id !== e.pointerId) return;
    if (!h.active)
      return stop(
        Math.hypot(e.clientX - h.startX, e.clientY - h.startY) >=
          (h.touch ? 9 : 6),
      );
    const p =
      enabled() && h.world === world() ? candidate(e.clientX, e.clientY) : null;
    // Commit the last visible pose, including its aim point, even when pointerup
    // arrives between animation frames. Releasing over a control still cancels.
    const shown =
      p &&
      (h.rendered || { x: p.x, z: p.z, lift: p.aim.lift, yaw: h.yaw ?? -0.4 });
    const pose = shown
      ? {
          lift: shown.lift,
          yaw: shown.yaw,
          pitch: shown.pitch,
          roll: shown.roll,
        }
      : null;
    stop(true);
    if (shown) drop(h.kind, { x: shown.x, z: shown.z }, pose);
  });
  window.addEventListener(
    "lostpointercapture",
    (e) => {
      if (held?.id === e.pointerId && e.target === held.source) cancel();
    },
    true,
  );
  // A cancel targeting another element can arrive before a mouse press acquires capture.
  window.addEventListener(
    "pointercancel",
    (e) => {
      if (held?.id === e.pointerId) cancel();
    },
    true,
  );
  document.addEventListener(
    "click",
    (e) => {
      // Keyboard activation has detail=0 and must keep the original tray controls usable.
      if (
        !suppressed ||
        e.detail === 0 ||
        !suppressed.source.contains(e.target)
      )
        return;
      if (
        performance.now() - suppressed.when < 800 &&
        (e.pointerId === undefined || e.pointerId === suppressed.id)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      suppressed = null;
    },
    true,
  );
  document.addEventListener("dragstart", (e) => {
    if (ui.contains(e.target) && e.target.closest(".trayitem"))
      e.preventDefault();
  });
  for (const type of ["blur", "pagehide", "resize"])
    window.addEventListener(type, cancel);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancel();
  });
  window.addEventListener("keydown", (e) => {
    if (held?.active && e.key === "Escape") cancel();
  });

  return {
    cancel,
    active: () => !!held?.active,
    aim: () =>
      held?.active && held.rendered
        ? { kind: held.kind, x: held.rendered.x, z: held.rendered.z }
        : null,
    draw(time) {
      if (!held) return;
      if (!enabled() || held.world !== world() || held.source.disabled)
        return cancel();
      if (!held.active) return;
      const r = renderer(),
        gl = r.kind === "webgl2" ? r.gl : null;
      const p = candidate(held.x, held.y);
      const useNative = !!(p && (!gl || (r.drawU && !gl.isContextLost())));
      preview.toggleAttribute("data-native", useNative);
      preview.toggleAttribute("data-mesh", useNative && !!gl);
      if (!useNative) return;
      held.yaw = reduced.matches ? -0.4 : -0.4 + Math.sin(time * 3.6) * 0.25;
      const lift = p.aim.lift,
        h = Math.min(1, lift / 61),
        pose = { lift, yaw: held.yaw, pitch: 0.42 * h, roll: -0.14 * h };
      held.rendered = { x: p.x, z: p.z, ...pose };
      r.airToy(world(), held.kind, p.x, p.z, lift, held.yaw, time, pose);
    },
  };
}
module.exports = { installToyDrag };
