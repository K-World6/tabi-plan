import { createRoot } from "react-dom/client";
import { start } from "#entry";
import { App } from "./App";
import "./styles.css";
import { applyTheme, themeId } from "./themes";
import { bindUpdate } from "./ui/update";
import { bindViewport } from "./ui/viewport";

applyTheme(themeId());
bindViewport();
bindUpdate();
createRoot(document.getElementById("root")!).render(<App />);
void start();
