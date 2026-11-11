/**
 * Messages between Server A (this app) and Server B (F18, F19). Server B is a
 * separate deployment with its own secret, key and store (§8.8; a demo
 * assumption, see README). A→B calls are authenticated with a shared HMAC
 * secret; that secret authenticates requests only and opens no data.
 */
export interface TallyRequest {
  sessionId: string;
  windowId: number;
  /** ε for B's own noise. B enforces its own per-session cap. */
  epsilon: number;
  /** Encrypted shares relayed from the phones (B's key only). */
  blobs: string[];
  /** Values per share (lost, fast). */
  width: number;
}

export interface TallyResponse {
  /** B's sums plus B's noise, mod 2^32, one per value. */
  sums: number[];
  /**
   * Indexes of relayed shares B could not use (not for this session/window,
   * malformed, duplicate). A drops the matching A-shares, so one broken phone
   * can't corrupt the total.
   */
  rejected: number[];
}

export interface GcStartRequest extends TallyRequest {
  bits: number;
  /** OT sender messages, one per bit of B's input. */
  ot: string[];
}

export interface GcStartResponse {
  gcId: string;
  /** OT receiver messages, one per bit. */
  ot: string[];
  rejected: number[];
}

export interface GcEvalRequest {
  gcId: string;
  tables: string[][];
  /** Labels for A's input wires, in circuit order (hex). */
  labelsA: string[];
  /** OT ciphertext pairs for B's input wires (hex). */
  ot: [string, string][];
}

export interface GcEvalResponse {
  /** The output wire's label. B can't read it; only A can decode it. */
  label: string;
}

export interface ServerB {
  publicKey(): Promise<string>;
  tally(req: TallyRequest): Promise<TallyResponse>;
  gcStart(req: GcStartRequest): Promise<GcStartResponse>;
  gcEval(req: GcEvalRequest): Promise<GcEvalResponse>;
}

export class ServerBError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
