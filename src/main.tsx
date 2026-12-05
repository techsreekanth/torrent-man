import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import { applyThemeToDocument, getStoredThemePreference } from "./lib/theme";
import "./index.css";

// Apply stored/system theme synchronously before first paint without an inline CSP-violating script.
applyThemeToDocument(getStoredThemePreference());

const rootElement = document.getElementById("root");
if (rootElement === null) {
  throw new Error("Missing #root element");
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
