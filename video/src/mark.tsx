import React from "react";
import { wavePath } from "./logo";

/** The static mark, for use inside HTML (phone screens, card backs). */
export const LogoMark: React.FC<{ size: number }> = ({ size }) => (
  <svg viewBox="0 0 64 64" width={size} height={size} style={{ display: "block", flexShrink: 0 }}>
    <circle cx={32} cy={32} r={31} fill="#0B1430" stroke="#2C3A63" strokeWidth={1} />
    <rect x={19} y={15} width={8} height={34} rx={4} fill="#FFFFFF" />
    <rect x={37} y={15} width={8} height={34} rx={4} fill="#FFFFFF" />
    <path d={wavePath(1)} fill="none" stroke="#F5B544" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
