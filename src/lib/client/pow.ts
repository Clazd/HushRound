"use client";

import { solvePow } from "../crypto/pow";
import { api } from "./api";

/** Fetch and solve a bot-check challenge. */
export async function botCheck(purpose: "create" | "join"): Promise<{ challenge: string; nonce: number } | null> {
  const res = await api<{ challenge: string; bits: number }>(`/api/challenge?purpose=${purpose}`);
  if (!res.ok) return null;
  const nonce = await solvePow(res.data.challenge, res.data.bits);
  return { challenge: res.data.challenge, nonce };
}
