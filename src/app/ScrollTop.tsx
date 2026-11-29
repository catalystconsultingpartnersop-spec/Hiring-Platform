"use client";

import { useEffect } from "react";

// A refresh on the homepage starts at the top (phones otherwise jump back to where you were),
// unless the link points somewhere on the page (#callback etc.).
export function ScrollTop() {
  useEffect(() => {
    if (location.hash) return;
    try {
      history.scrollRestoration = "manual";
    } catch {}
    window.scrollTo(0, 0);
    return () => {
      try {
        history.scrollRestoration = "auto";
      } catch {}
    };
  }, []);
  return null;
}
