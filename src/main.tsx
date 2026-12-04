import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { installSplashGuards } from "./app/splash";
import "./styles/index.css";

// Antes de montar nada: si el arranque falla, el splash de index.html no debe quedarse tapando la página.
installSplashGuards();

const root = document.getElementById("root");
if (!root) throw new Error("Falta el elemento #root");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
