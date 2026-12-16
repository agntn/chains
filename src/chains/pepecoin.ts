import {
  encodeLegacy,
  legacyAddress,
  legacyLayout,
  settle,
  writeAddress,
} from "../core/address.ts";
import type { DecodedAddress, LegacyVersions } from "../core/address.ts";
import { base58CheckFault } from "../core/base58check.ts";
import { UTXO } from "../core/chain.ts";
import { InvalidAddressError } from "../core/errors.ts";

/** Version bytes of the legacy addresses, in the order the reason names them. */
const VERSIONS: LegacyVersions = [
  [0x38, "p2pkh"],
  [0x16, "p2sh"],
];

export class Pepecoin extends UTXO {
  static readonly key = "pepecoin" as const;
  readonly name = "Pepecoin";
  readonly symbol = "PEP";
  override readonly decimals = 8;
  readonly explorer = "https://peppool.space";
  override readonly bip44 = 3434;
  override readonly caip2 = "bip122:37981c0c48b8d48965376c8a42ece9a0";
  override readonly magic = "c0a0f0e0";
  override readonly pow = "scrypt";

  /**
   * Base58Check under 0x38 (`P...`) and 0x16 (`9...` or `A...`), 25 bytes with the
   * checksum verified. No bech32: the fork carries Dogecoin's timed-out segwit. 0x16 is
   * Dogecoin's script version too, kept because Pepecoin has no other one.
   *
   * @param {string} address - Candidate Pepecoin address.
   * @returns {string} The accepted address unchanged.
   */
  override assertAddress(address: string): string {
    const fault = base58CheckFault(address, 34, legacyLayout(VERSIONS));
    if (fault) throw new InvalidAddressError(this.key, address, fault);
    return address;
  }

  [writeAddress](address: DecodedAddress): string {
    return encodeLegacy(address, VERSIONS);
  }

  /**
   * The kind behind the version byte, with the hash it pays to.
   *
   * @param {string} address - Candidate Pepecoin address.
   * @returns {DecodedAddress} Kind and payload.
   */
  override decodeAddress(address: string): DecodedAddress {
    this.assertAddress(address);
    return settle(this.key, address, legacyAddress(address, 34, VERSIONS));
  }
}
