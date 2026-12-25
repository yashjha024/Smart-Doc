import type { AnchorHTMLAttributes } from "react";
import type { AppRoute } from "../../types/navigation";

/** A real link to a page of the app, so it can be opened in a new tab or copied. */
export function RouteLink({ to, ...rest }: { to: AppRoute } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return <a href={`#/${to}`} {...rest} />;
}
