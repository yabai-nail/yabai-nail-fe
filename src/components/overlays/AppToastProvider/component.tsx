"use client";

import { Toast } from "@heroui/react";

/**
 * The toast host. Admin write failures are raised into it by `AdminErrorToasts`, which
 * sits inside the console's locale boundary so it can name them in the reader's language.
 */
export function AppToastProvider() {
  return (
    <Toast.Provider
      className="app-toast-region"
      placement="top end"
      gap={10}
      maxVisibleToasts={3}
      width="min(24rem, calc(100vw - 2rem))"
    />
  );
}
