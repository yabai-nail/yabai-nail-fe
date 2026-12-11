"use client";

import { useEffect } from "react";

import { useApiErrorText } from "@/lib/api-error-text";
import { notifyError } from "@/lib/app-toast";
import { setMutationErrorNotifier } from "@/service";

/**
 * Raises every failed admin write (see client.ts) as a toast, named in the reader's
 * language through the shared code catalogue rather than the API's unaccented Vietnamese.
 * Mounted inside the console's locale boundary, which is where `admin.apiErrors` lives.
 */
export function AdminErrorToasts() {
  const explain = useApiErrorText();
  useEffect(() => {
    setMutationErrorNotifier((error) => notifyError(explain(error)));
    return () => setMutationErrorNotifier(null);
  }, [explain]);
  return null;
}
