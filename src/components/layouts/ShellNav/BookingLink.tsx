"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, type ComponentProps } from "react";
import { ButtonLink } from "@/components/site";

type BookingLinkProps = ComponentProps<typeof ButtonLink> & { href: string };

export function BookingLink(props: BookingLinkProps) {
  return (
    <Suspense fallback={<ButtonLink {...props} />}>
      <BookingLinkWithBranch {...props} />
    </Suspense>
  );
}

function BookingLinkWithBranch({ href, ...props }: BookingLinkProps) {
  const branchId = useSearchParams()?.get("branchId");
  return <ButtonLink {...props} href={branchId ? { pathname: href, query: { branchId } } : href} />;
}
