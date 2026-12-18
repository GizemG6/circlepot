import { Networks } from "@stellar/stellar-sdk";

export const NETWORK_PASSPHRASE =
  import.meta.env.VITE_NETWORK_PASSPHRASE ?? Networks.TESTNET;
export const RPC_URL =
  import.meta.env.VITE_RPC_URL ?? "https://soroban-testnet.stellar.org";
/** Circlepot on testnet. Override with VITE_CONTRACT_ID for your own deployment. */
export const CONTRACT_ID: string =
  import.meta.env.VITE_CONTRACT_ID || "CBOFW4MGAXBFQYG4OLLQHEY2GHDM5XEQA66SCAI5TICIUX7DP6N6CQEV";

/** Native XLM's Stellar Asset Contract on testnet — handy for demos. */
export const DEFAULT_TOKEN: string =
  import.meta.env.VITE_DEFAULT_TOKEN ??
  "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const DEFAULT_TOKEN_LABEL: string =
  import.meta.env.VITE_DEFAULT_TOKEN_LABEL ?? "XLM";

/** Stellar Asset Contracts use 7 decimals. */
export const DECIMALS = 7;
export const EXPLORER = "https://stellar.expert/explorer/testnet";
