import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@/styles/globals.css";
// Tailwind + shadcn/ui (#128) comes with the operator pages and the shared dialog, not here (#611): the blog does not use it.
import { App } from "@/app";

// The rare 한글 of the font, beside the first screen instead of before it (#624). Without it those letters use the device font.
import("@/styles/pretendard-rare.css").catch(() => undefined);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
