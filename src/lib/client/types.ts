import type { Released } from "../privacy/release";
import type { Preview } from "../rewrite/types";
import type { HostView, StudentView } from "../session/service";

export type { HostView, StudentView, Released, Preview };

export interface RewriteResponse {
  round: number;
  preview: Preview;
  previewSig: string;
  itemSig: string;
  /** Sealed sessions only. */
  sealSig?: string;
}
