// Screens use react-router links and navigation, so every test screen is drawn inside a router (as in main.tsx).
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { render as draw } from "@testing-library/react";

export const render = (ui: ReactElement, path = "/blog") => draw(ui, { wrapper: ({ children }) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter> });
