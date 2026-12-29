import type { ReactNode } from "react";
import { Street } from "./Street";
import { Van } from "./Van";
import { lookOf } from "./looks";

/** Houses and a road along the bottom of a page. */
export function Town({ children, always, van }: { children?: ReactNode; always?: boolean; van?: string }) {
  return (
    <div className={`town${always ? " town-always" : ""}`} aria-hidden="true">
      <Street height={118} />
      <div className="town-road">
        {van && <Van name={van} color={lookOf([], "").color} width={104} />}
        {children}
      </div>
    </div>
  );
}
