import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";

const mount = () => createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const boot = window.RIPPLE_BOOT;
if (boot) {
  let vi = navigator.language.toLowerCase().startsWith('vi');
  try { vi = JSON.parse(localStorage.getItem('ripple.revision3.save.v1') || 'null')?.settings?.lang === 'vi' || vi; } catch { /* localStorage unavailable */ }
  boot.step(1, vi ? 'Đang mở mặt hồ' : 'Opening the pond');
  boot.start(mount);
} else mount();
