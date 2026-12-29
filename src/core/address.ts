import { base58 } from "@agntn/encodings/base58";
import { hex } from "@agntn/encodings/hex";
import { decodeBase58Check } from "./base58check.ts";
import type { Base58CheckLayout } from "./base58check.ts";
import type { Chain } from "./chain.ts";
import { AddressDecodingUnsupportedError, ChainsError } from "./errors.ts";
import { stripControlCharacters } from "./text.ts";
import type { ChainKey } from "./types.ts";

/** What an address pays to: a Bitcoin script template, another chain's own format, or an account. */
export type AddressKind =
  | "p2pkh"
  | "p2sh"
  | "p2wpkh"
  | "p2wsh"
  | "p2tr"
  | "p2a"
  | "witness"
  | "p2pk"
  | "tex"
  | "mweb"
  | "sapling"
  | "unified"
  | "byron"
  | "base"
  | "pointer"
  | "enterprise"
  | "reward"
  | "account";

/** The digest a payload came out of, so Decred's RIPEMD-160 of BLAKE-256 never passes for a HASH160. */
export type AddressHash = "hash160" | "hash256" | "sha256" | "ripemd160-blake256" | "blake2b-224";

/** The signature scheme a Decred address commits to, read off its type bytes. */
export type AddressSignature = "ecdsa-secp256k1" | "ed25519" | "schnorr-secp256k1";

/** An address read back into what it pays to. */
export interface DecodedAddress {
  readonly kind: AddressKind;
  /** Lowercase hex without `0x`, leading zeros included. */
  readonly payload?: string;
  /** The digest when the address identifies one. */
  readonly hash?: AddressHash;
  /** Witness version of a `witness` program no BIP names yet. */
  readonly version?: number;
  readonly signature?: AddressSignature;
  /** Whether a Cardano credential hashes a key or a script, read off the header's low bit. */
  readonly credential?: "key" | "script";
  /** Stellar prefix. `M` keeps the muxed ID in the payload. */
  readonly strKey?: "G" | "M" | "C";
  /** Set on the CashTokens-aware CashAddr types, which pay to the same hash as their plain twins. */
  readonly tokens?: true;
}

/** Base58Check version bytes a chain pays to, in the order its reason names them. */
export type LegacyVersions = readonly (readonly [number, "p2pkh" | "p2sh"])[];

/** A custom chain may already have its own encodeAddress method. */
export const writeAddress = Symbol("writeAddress");

/**
 * A plain payload has no flags to lose in translation.
 * @param {DecodedAddress} address - Parts to encode.
 * @param {AddressHash} [hash] - The one permitted digest, if any.
 * @param {DecodedAddress["strKey"]} [strKey] - Expected Stellar prefix.
 * @returns {boolean} Whether the metadata fits.
 */
export function hasOnlyPayload(
  address: DecodedAddress,
  hash?: AddressHash,
  strKey?: DecodedAddress["strKey"],
): boolean {
  return (
    (address.hash === undefined || address.hash === hash) &&
    address.strKey === strKey &&
    address.tokens === undefined &&
    address.version === undefined &&
    address.signature === undefined &&
    address.credential === undefined
  );
}

/**
 * Legacy addresses have no room for flags or witness versions.
 * @param {DecodedAddress} address - Script kind and HASH160.
 * @param {LegacyVersions} versions - The decoder's version table.
 * @returns {string} A Base58Check address.
 */
export function encodeLegacy(address: DecodedAddress, versions: LegacyVersions): string {
  const { kind, payload } = address;
  const entry = versions.find(([, candidate]) => candidate === kind);
  if (!entry) throw new ChainsError(`Unsupported legacy address kind: ${JSON.stringify(kind)}`);
  if (typeof payload !== "string" || !/^[0-9a-f]{40}$/i.test(payload)) {
    throw new ChainsError(`${kind} needs a 20-byte HASH160 in hex`);
  }
  if (!hasOnlyPayload(address, "hash160")) {
    throw new ChainsError(`Legacy ${kind} takes only a HASH160`);
  }
  const prefix = entry[0].toString(16).padStart(2, "0");
  return base58.encode(hex.decode(prefix + payload), { check: true });
}

/**
 * Bytes as lowercase hex, without leaning on `Uint8Array.prototype.toHex` that Node 24 lacks.
 * @param {ArrayLike<number>} bytes - Bytes to write.
 * @returns {string} Two digits a byte.
 */
export function toHex(bytes: ArrayLike<number>): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The layout `base58CheckFault` checks a legacy address against: 25 bytes under these versions.
 * @param {LegacyVersions} versions - Version bytes and the kinds behind them.
 * @returns {Base58CheckLayout} Width and version bytes.
 */
export function legacyLayout(versions: LegacyVersions): Base58CheckLayout {
  return { width: 25, versions: versions.map(([version]) => version) };
}

/**
 * Reads a one-byte-version Base58Check address into its kind and HASH160.
 * @param {string} address - Candidate address.
 * @param {number} maxLength - Maximum accepted character count.
 * @param {LegacyVersions} versions - Version bytes and the kinds behind them.
 * @returns {DecodedAddress | undefined} The kind and hash, or undefined when it is not one of these.
 */
export function legacyAddress(
  address: string,
  maxLength: number,
  versions: LegacyVersions,
): DecodedAddress | undefined {
  const bytes = decodeBase58Check(address, maxLength);
  const kind = versions.find(([version]) => version === bytes?.[0])?.[1];
  if (bytes?.length !== 25 || kind === undefined) return undefined;
  return { kind, payload: toHex(bytes.subarray(1, 21)), hash: "hash160" };
}

/**
 * Hands back what a reader made of an address its chain's validator already accepted.
 * @param {ChainKey} chain - Chain that read it.
 * @param {string} address - The accepted address.
 * @param {DecodedAddress | undefined} decoded - What the reader made of it.
 * @returns {DecodedAddress} The decoded address.
 * @throws {ChainsError} When validator and reader disagree, which is a bug in this package.
 */
export function settle(
  chain: ChainKey,
  address: string,
  decoded: DecodedAddress | undefined,
): DecodedAddress {
  if (decoded === undefined) {
    throw new ChainsError(`${chain} accepted ${JSON.stringify(address)} but could not decode it`);
  }
  return decoded;
}

/**
 * One line naming what the address pays to, control characters blanked since a custom chain writes its own.
 * @param {Readonly<DecodedAddress> | undefined} decoded - The decoded address, if the chain could tell.
 * @returns {string | undefined} Kind, qualifiers and payload, as in `p2pkh, hash160 a955...`; nothing for an account.
 */
export function describeAddress(decoded: Readonly<DecodedAddress> | undefined): string | undefined {
  if (decoded === undefined || decoded.kind === "account") return undefined;
  const kind = decoded.version === undefined ? decoded.kind : `${decoded.kind} v${decoded.version}`;
  const qualifiers = [
    decoded.signature,
    decoded.credential,
    decoded.tokens ? "CashTokens" : undefined,
  ].filter(Boolean);
  const head = qualifiers.length === 0 ? kind : `${kind} (${qualifiers.join(", ")})`;
  const line =
    decoded.payload === undefined
      ? head
      : `${head}, ${decoded.hash ?? "payload"} ${decoded.payload}`;
  return stripControlCharacters(line);
}

/**
 * Decodes the address, or only checks it on a custom UTXO chain that never said what it pays to.
 * @param {Readonly<Chain>} chain - Chain to read it on.
 * @param {string} address - Address to read.
 * @returns {DecodedAddress | undefined} What it pays to, when the chain can tell.
 */
export function decodeOrCheck(chain: Readonly<Chain>, address: string): DecodedAddress | undefined {
  try {
    return chain.decodeAddress(address);
  } catch (error) {
    if (!(error instanceof AddressDecodingUnsupportedError)) throw error;
    return undefined;
  }
}
