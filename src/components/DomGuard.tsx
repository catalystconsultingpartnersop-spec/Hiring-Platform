"use client";

import { useEffect } from "react";

// Some browsers change the page's text behind the scenes (built-in translation,
// in-app browsers, extensions). When the page then updates, the browser throws
// "The object can not be found here" and the visitor lands on the error page.
// This makes those two operations forgiving, so the page carries on.
export function DomGuard() {
  useEffect(() => {
    const proto = Node.prototype as Node & { __tccGuard?: boolean };
    if (proto.__tccGuard) return;
    proto.__tccGuard = true;
    const removeChild = proto.removeChild;
    proto.removeChild = function <T extends Node>(this: Node, child: T): T {
      if (child.parentNode !== this) {
        if (child.parentNode) child.parentNode.removeChild(child);
        return child;
      }
      return removeChild.call(this, child) as T;
    };
    const insertBefore = proto.insertBefore;
    proto.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
      if (ref && ref.parentNode !== this) return this.appendChild(node) as T;
      return insertBefore.call(this, node, ref) as T;
    };
  }, []);
  return null;
}
