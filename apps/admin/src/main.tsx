import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return (
    <main className="admin-shell">
      <p className="eyebrow">Dhoondlai operations</p>
      <h1>Admin shell ready</h1>
      <p>
        Scraper health, vendor runs, stale-data decisions, and approved write
        workflows will live here once the operational UI is defined.
      </p>
      <p className="status">
        No provider credentials or write actions are enabled.
      </p>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Root element was not found");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
