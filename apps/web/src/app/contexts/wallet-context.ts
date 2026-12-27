import type { SessionKit, Session, SerializedSession } from "@wharfkit/session";
import { createContext } from "react";

import type {
  MultisigState,
  RammarketTableResponse,
  TransactionAlert,
  WalletAccount,
  WalletTransaction,
} from "../types/blockchain";
import type { NetworkEndpoints } from "../utilities/network-endpoints";

export interface WalletContextType {
  sessionKit: SessionKit | null;
  hasWalletHistory: boolean;
  restoringSession: boolean;
  walletLoadFailed: boolean;
  session: Session | null;
  walletAccount: WalletAccount;
  transactionPending: boolean;
  transactionAlert: TransactionAlert;
  setTransactionAlert: (value: TransactionAlert) => void;
  dismissTransactionAlert: () => void;
  tokenPrice: number | null;
  multisig: MultisigState;
  setMultisig: (
    value: MultisigState | ((prev: MultisigState) => MultisigState),
  ) => void;
  globalQueryParams: Record<string, string>;
  setGlobalQueryParams: (value: Record<string, string>) => void;
  removeUser: (user: SerializedSession) => Promise<void>;
  rammarket: RammarketTableResponse | null;
  ramPrice: number;
  submitTransaction: (transaction: WalletTransaction) => void;
  refresh: string | null;
  login: () => void;
  logout: () => void;
  switchUser: (user: SerializedSession) => Promise<void>;
  showWalletConnectModal: () => Promise<void>;
  connectWallet: (provider: string, autoConnect?: boolean) => Promise<void>;
  networkEndpoints: NetworkEndpoints;
  setNetworkEndpoints: (endpoints: NetworkEndpoints) => void;
}

export const WalletContext = createContext<WalletContextType | null>(null);
