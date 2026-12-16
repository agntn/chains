/** Chains error hierarchy. */

import type { ChainKey } from "./types.ts";

/** Base class for failures surfaced through chains. */
export class ChainsError extends Error {
  constructor(message: string, options?: Readonly<ErrorOptions>) {
    super(message, options);
    this.name = "ChainsError";
  }
}

/** A canonical key resolved, but no class is registered under it. */
export class UnknownChainError extends ChainsError {
  readonly key: string;

  constructor(key: string) {
    super(`Unknown chain: ${key}`);
    this.name = "UnknownChainError";
    this.key = key;
  }
}

/** Caller input matched no known alias. */
export class UnsupportedChainError extends ChainsError {
  readonly input: string;

  constructor(input: string) {
    // Quoted so whitespace-only and control-character input stays visible in logs
    // instead of producing a message with an invisible or line-broken subject.
    super(`Unsupported chain: ${JSON.stringify(input)}`);
    this.name = "UnsupportedChainError";
    this.input = input;
  }
}

/** An address failed its chain's format check. */
export class InvalidAddressError extends ChainsError {
  /**
   * Canonical chain key, usable as an identifier.
   *
   * Validators used to pass whatever read well in the message, so the field held
   * "EVM" for every EVM chain and a display name for the rest. A caller matching
   * on it got a different vocabulary per chain family.
   */
  readonly chain: ChainKey;
  readonly address: string;
  /**
   * What the check tripped on, when the validator can tell: a model that only reads
   * "invalid" retries the same string or guesses at the fault. A custom chain writes
   * its own, so a surface strips control characters before printing it.
   */
  readonly reason?: string;

  constructor(chain: ChainKey, address: string, reason?: string) {
    super(`Invalid ${chain} address: ${address}${reason ? ` - ${reason}` : ""}`);
    this.name = "InvalidAddressError";
    this.chain = chain;
    this.address = address;
    this.reason = reason;
  }
}

/** The chain carries no address validator. */
export class AddressValidationUnsupportedError extends ChainsError {
  readonly chain: ChainKey;

  constructor(chain: ChainKey) {
    super(`Address validation is not supported for ${chain}`);
    this.name = "AddressValidationUnsupportedError";
    this.chain = chain;
  }
}

/** The address holds, but the chain can't say what it pays to. */
export class AddressDecodingUnsupportedError extends ChainsError {
  readonly chain: ChainKey;

  constructor(chain: ChainKey) {
    super(`Address decoding is not supported for ${chain}`);
    this.name = "AddressDecodingUnsupportedError";
    this.chain = chain;
  }
}

/** No address writer on this chain, regardless of payload. */
export class AddressEncodingUnsupportedError extends ChainsError {
  readonly chain: ChainKey;

  constructor(chain: ChainKey) {
    super(`Address encoding is not supported for ${chain}`);
    this.name = "AddressEncodingUnsupportedError";
    this.chain = chain;
  }
}

/** A transaction id failed its chain's format check. */
export class InvalidTxidError extends ChainsError {
  readonly chain: ChainKey;
  readonly txid: string;
  /** What the check tripped on, under the contract of {@link InvalidAddressError.reason}. */
  readonly reason?: string;

  constructor(chain: ChainKey, txid: string, reason?: string) {
    super(`Invalid ${chain} txid: ${txid}${reason ? ` - ${reason}` : ""}`);
    this.name = "InvalidTxidError";
    this.chain = chain;
    this.txid = txid;
    this.reason = reason;
  }
}

/** The chain carries no transaction id validator. */
export class TxidValidationUnsupportedError extends ChainsError {
  readonly chain: ChainKey;

  constructor(chain: ChainKey) {
    super(`Txid validation is not supported for ${chain}`);
    this.name = "TxidValidationUnsupportedError";
    this.chain = chain;
  }
}
