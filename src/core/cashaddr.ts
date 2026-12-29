import { fromWordsUnsafe, toWords } from "@agntn/encodings/bech32";
import { hex } from "@agntn/encodings/hex";
import { toHex } from "./address.ts";
import type { DecodedAddress } from "./address.ts";
import { ChainsError } from "./errors.ts";

type Prefix = "bitcoincash" | "ecash";

/** Only Bitcoin Cash pays to 32-byte script hashes and the two CashTokens types. */
const HASH_LENGTHS: Record<Prefix, readonly (readonly number[])[]> = {
  bitcoincash: [[20], [20, 32], [20], [20, 32]],
  ecash: [[20], [20]],
};

const ALPHABET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATORS = [0x98f2bc8e61n, 0x79b76d99e2n, 0xf33e5fb3c4n, 0xae2eabe2a8n, 0x1e4f43e470n];
/** A version byte and the spec's largest hash, 64 bytes, fill 104 digits, the checksum takes 8 more. */
const MAX_DIGITS = 112;

/** What a CashAddr payload carries once its checksum holds and its version byte agrees with it. */
export interface CashAddrContent {
  /** The type field of the version byte: 0 pay-to-pubkey-hash, 1 pay-to-script-hash, and so on. */
  readonly type: number;
  readonly hash: Uint8Array;
}

/**
 * The CashAddr polymod, on BigInt because its 40-bit residue outgrows number's bitwise operators.
 *
 * @param {string} prefix - Lowercase prefix the checksum is taken under.
 * @param {readonly number[]} digits - Payload digits with eight checksum slots.
 * @returns {bigint} The checksum for zeroed slots, or zero for a valid address.
 */
function polymod(prefix: string, digits: readonly number[]): bigint {
  const prefixDigits = Array.from(prefix, (character) => (character.codePointAt(0) ?? 0) & 31);
  let checksum = 1n;
  for (const value of [...prefixDigits, 0, ...digits]) {
    const top = checksum >> 35n;
    checksum = ((checksum & 0x07ffffffffn) << 5n) ^ BigInt(value);
    for (const [bit, generator] of GENERATORS.entries()) {
      if ((top >> BigInt(bit)) & 1n) checksum ^= generator;
    }
  }
  return checksum ^ 1n;
}

/**
 * Payload digits behind an optional prefix, case judged over the whole string as the spec does.
 *
 * @param {string} address - Candidate address.
 * @param {string} prefix - Lowercase prefix the address may carry.
 * @returns {number[] | undefined} Payload digits including the checksum, or invalid input.
 */
function payloadDigits(address: string, prefix: string): number[] | undefined {
  if (/[^A-Za-z0-9:]/.test(address)) return undefined;
  const lower = address.toLowerCase();
  if (address !== lower && address !== address.toUpperCase()) return undefined;
  const payload = lower.startsWith(`${prefix}:`) ? lower.slice(prefix.length + 1) : lower;
  if (payload.length <= 8 || payload.length > MAX_DIGITS) return undefined;
  const digits = Array.from(payload, (character) => ALPHABET.indexOf(character));
  return digits.includes(-1) ? undefined : digits;
}

/**
 * Reads the version byte the way Bitcoin Cash Node does: the reserved top bit clear, and the
 * hash as long as the size bits say, 20 + 4n bytes, doubled when the third bit is set.
 *
 * @param {ArrayLike<number>} bytes - Version byte followed by the hash.
 * @returns {number | undefined} The type field, or a payload the version disowns.
 */
function versionType(bytes: ArrayLike<number>): number | undefined {
  const version = bytes[0] ?? 0x80;
  if (version & 0x80) return undefined;
  const size = (20 + 4 * (version & 0x03)) * (version & 0x04 ? 2 : 1);
  return bytes.length === size + 1 ? version >> 3 : undefined;
}

function cashAddrType(address: DecodedAddress): number {
  const { kind, tokens, version, signature, credential, strKey } = address;
  if (kind !== "p2pkh" && kind !== "p2sh") {
    throw new ChainsError(`Unsupported CashAddr kind: ${JSON.stringify(kind)}`);
  }
  if (strKey !== undefined) throw new ChainsError("CashAddr takes no StrKey prefix");
  if (version !== undefined || signature !== undefined || credential !== undefined) {
    throw new ChainsError("CashAddr takes no witness version, signature or credential");
  }
  if (tokens !== undefined && tokens !== true) {
    throw new ChainsError("Use tokens: true for CashTokens or omit tokens");
  }
  return Number(kind === "p2sh") + 2 * Number(tokens === true);
}

function cashAddrWords(address: DecodedAddress, prefix: Prefix): number[] {
  const type = cashAddrType(address);
  const lengths = HASH_LENGTHS[prefix][type];
  if (!lengths) throw new ChainsError(`${prefix} does not support CashTokens`);
  const { payload, hash } = address;
  if (
    typeof payload !== "string" ||
    !lengths.includes(payload.length / 2) ||
    !/^[a-f0-9]+$/i.test(payload)
  ) {
    throw new ChainsError(
      `${prefix} ${address.kind} needs a ${lengths.join(" or ")}-byte hash in hex`,
    );
  }
  const long = payload.length === 64;
  const digest = long ? "hash256" : "hash160";
  if (hash !== undefined && hash !== digest) {
    throw new ChainsError(`Expected ${digest} for this CashAddr payload`);
  }
  const version = (type << 3) | (long ? 3 : 0);
  return toWords(hex.decode(version.toString(16).padStart(2, "0") + payload));
}

/**
 * The prefix counts towards the checksum even when a wallet leaves it off.
 * @param {DecodedAddress} address - Key or script hash and optional CashTokens flag.
 * @param {Prefix} prefix - Mainnet prefix.
 * @returns {string} Lowercase CashAddr with its prefix.
 */
export function encodeCashAddr(address: DecodedAddress, prefix: Prefix): string {
  const digits = cashAddrWords(address, prefix);
  digits.push(0, 0, 0, 0, 0, 0, 0, 0);
  let checksum = polymod(prefix, digits);
  for (let i = 1; i <= 8; i++) {
    digits[digits.length - i] = Number(checksum & 31n);
    checksum >>= 5n;
  }
  return `${prefix}:${digits.map((digit) => ALPHABET[digit]).join("")}`;
}

/**
 * Checks the prefix, padding and checksum, then the hash lengths the chain pays to.
 * @param {string} address - Candidate address.
 * @param {Prefix} prefix - Lowercase mainnet prefix.
 * @returns {CashAddrContent | undefined} Type and hash, or invalid input.
 */
export function decodeCashAddr(address: string, prefix: Prefix): CashAddrContent | undefined {
  const digits = payloadDigits(address, prefix);
  if (digits === undefined || polymod(prefix, digits) !== 0n) return undefined;
  const bytes = fromWordsUnsafe(digits.slice(0, -8));
  if (!bytes) return undefined;
  const type = versionType(bytes);
  if (type === undefined || !HASH_LENGTHS[prefix][type]?.includes(bytes.length - 1)) {
    return undefined;
  }
  return { type, hash: bytes.subarray(1) };
}

/**
 * What a CashAddr type pays to: odd types hash a script, 2 and 3 are the CashTokens-aware twins.
 * @param {number} type - Type field a chain already accepted.
 * @param {ArrayLike<number>} hash - The hash behind it.
 * @returns {DecodedAddress} Kind, hash and the CashTokens flag.
 */
export function cashAddrKind(type: number, hash: ArrayLike<number>): DecodedAddress {
  const decoded: DecodedAddress = {
    kind: type % 2 === 0 ? "p2pkh" : "p2sh",
    payload: toHex(hash),
    hash: hash.length === 32 ? "hash256" : "hash160",
  };
  return type >= 2 ? { ...decoded, tokens: true } : decoded;
}
