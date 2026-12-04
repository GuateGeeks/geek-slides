// Primero el splash: al evaluarse instala sus guardias (salida (b), spec 9.2) antes que cualquier otro módulo,
// así que un módulo de la app que lance al cargar también quita el splash. No mover este import.
import { installSplashGuards } from "./app/splash";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./styles/index.css";

// Antes de montar nada (ya instaladas si había splash; la llamada es idempotente).
installSplashGuards();

const root = document.getElementById("root");
if (!root) throw new Error("Falta el elemento #root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
