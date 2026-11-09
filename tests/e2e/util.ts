import type { BrowserContext, Page, Request } from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";

/** Record every request a context makes, to prove nothing leaves our origin. */
export function recordRequests(ctx: BrowserContext, into: string[]) {
  ctx.on("request", (r: Request) => into.push(r.url()));
}

export function thirdParty(urls: string[], origin: string): string[] {
  return urls.filter((u) => !u.startsWith(origin) && !u.startsWith("data:") && !u.startsWith("blob:"));
}

/** Decode the QR code on the projector, as a phone camera would. */
export async function scanQr(page: Page): Promise<string> {
  const el = page.getByTestId("qr");
  await el.locator("svg").waitFor();
  const png = PNG.sync.read(await el.screenshot());
  const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  if (!code) throw new Error("QR code not readable");
  return code.data;
}
