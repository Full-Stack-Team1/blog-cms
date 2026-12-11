import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@/styles/globals.css";
// Tailwind + shadcn/ui (#128) as its own stylesheet, so the blog CSS above is not run through Tailwind.
import "@/styles/tailwind.css";
import { App } from "@/app";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
