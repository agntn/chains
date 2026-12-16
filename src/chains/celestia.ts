import { CosmosSDK } from "../core/cosmos-sdk.ts";

export class Celestia extends CosmosSDK {
  static readonly key = "celestia" as const;
  readonly name = "Celestia";
  readonly symbol = "TIA";
  override readonly decimals = 6;
  readonly explorer = "https://www.mintscan.io/celestia";
  override readonly bip44 = 118;
  override readonly caip2 = "cosmos:celestia";
  override readonly rpcDefault = "https://celestia-rpc.publicnode.com";

  constructor() {
    super("celestia");
  }
}
