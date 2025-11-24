export enum Currency {
  CNY = 'CNY',
  JPY = 'JPY',
  UNKNOWN = 'UNKNOWN'
}

export enum SourceType {
  INTERNAL_DOMESTIC = 'Internal-Domestic',
  INTERNAL_JAPAN = 'Internal-Japan',
  EXTERNAL_BANK = 'External-Bank',
  EXTERNAL_DETAILS = 'External-Details',
  UNKNOWN = 'Unknown-Source'
}

export interface Transaction {
  id: string;
  date: Date;
  description: string;
  amount: number;
  currency: Currency;
  sourceType: SourceType;
  originalRow?: string; 
}

export enum MatchStatus {
  MATCHED = 'MATCHED', // Exact match
  EXPLAINABLE_DIFF = 'EXPLAINABLE_DIFF', // Within 5% tolerance (Fees/FX)
  MANY_TO_ONE = 'MANY_TO_ONE', // Multiple Internal -> 1 External
  ONE_TO_MANY = 'ONE_TO_MANY', // 1 Internal -> Multiple External
  MISSING_EXTERNAL = 'MISSING_EXTERNAL', // In Internal, not in External
  MISSING_INTERNAL = 'MISSING_INTERNAL', // In External, not in Internal
  AMOUNT_MISMATCH = 'AMOUNT_MISMATCH', // Found counterpart but amount differs significantly (>5%)
}

export interface ReconciliationRecord {
  id: string;
  date: Date;
  internalTx?: Transaction;
  externalTx?: Transaction;
  status: MatchStatus;
  diffAmount: number;
  aiAnalysis?: string;
}

export interface AuditStats {
  totalRecords: number;
  matchedCount: number;
  discrepancyCount: number;
  totalDiffValueCNY: number; // Approximate
}

export interface AiParsedData {
  internal: {
    date: string;
    description: string;
    amount: number;
    currency: string;
  }[];
  external: {
    date: string;
    description: string;
    amount: number;
    currency: string;
  }[];
}