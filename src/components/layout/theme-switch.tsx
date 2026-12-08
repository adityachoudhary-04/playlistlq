"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeSwitch() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try { localStorage.setItem("playlistiq.theme", dark ? "dark" : "light"); } catch { /* In-memory fallback. */ }
  }
  return <Button variant="outline" size="icon" className="theme-switch" onClick={toggle}>
    <Moon className="light-only" aria-hidden="true" /><Sun className="dark-only" aria-hidden="true" />
    <span className="sr-only light-only">Switch to dark mode</span>
    <span className="sr-only dark-only">Switch to light mode</span>
  </Button>;
}
