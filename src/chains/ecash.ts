import { settle, writeAddress } from "../core/address.ts";
import type { DecodedAddress } from "../core/address.ts";
import { cashAddrKind, decodeCashAddr, encodeCashAddr } from "../core/cashaddr.ts";
import { UTXO } from "../core/chain.ts";
import { InvalidAddressError } from "../core/errors.ts";

export class Ecash extends UTXO {
  static readonly key = "ecash" as const;
  readonly name = "eCash";
  readonly symbol = "XEC";
  override readonly decimals = 2;
  readonly explorer = "https://explorer.e.cash";
  override readonly bip44 = 899;
  override readonly magic = "e3e1f3e8";
  override readonly pow = "sha256d";

  /**
   * CashAddr with the checksum verified under the `ecash` prefix, written or not, so a bare
   * Bitcoin Cash address fails the way a typo does. Version 0x00 pay-to-pubkey-hash and 0x08
   * pay-to-script-hash over a 20-byte hash only. Legacy base58 stays out, same bytes as Bitcoin.
   *
   * @param {string} address - Candidate eCash address.
   * @returns {string} The accepted address unchanged.
   */
  override assertAddress(address: string): string {
    if (!decodeCashAddr(address, "ecash")) {
      throw new InvalidAddressError(this.key, address);
    }
    return address;
  }

  [writeAddress](address: DecodedAddress): string {
    return encodeCashAddr(address, "ecash");
  }

  /**
   * eCash pays to a 20-byte hash for both keys and scripts.
   *
   * @param {string} address - Candidate eCash address.
   * @returns {DecodedAddress} Kind and payload.
   */
  override decodeAddress(address: string): DecodedAddress {
    this.assertAddress(address);
    const content = decodeCashAddr(address, "ecash");
    return settle(this.key, address, content && cashAddrKind(content.type, content.hash));
  }
}
