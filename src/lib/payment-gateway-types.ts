export type GatewayProviderName = "xendit" | "atc" | "mock";
export type GatewayMode = "sandbox" | "production" | "mock";

export type GatewayInternalDepositStatus =
  | "PENDING"
  | "PAID"
  | "EXPIRED"
  | "FAILED";

export type GatewayInternalDisbursementStatus =
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export interface GatewayRuntimeConfig {
  provider: GatewayProviderName;
  mode: GatewayMode;
  isConfigured: boolean;
  isMockMode: boolean;
  qrisEnabled: boolean;
  vaEnabled: boolean;
  disbursementEnabled: boolean;
  vaBanks: string[];
  depositBankFee: number;
  wdBankFee: number;
  statusReason?: string;
}

export interface CreateQrisChargeParams {
  externalId: string;
  amount: number;
  expiresAt: Date;
}

export interface CreateQrisChargeResult {
  provider: GatewayProviderName;
  qrString: string;
  summary: Record<string, unknown>;
}

export interface CreateVirtualAccountParams {
  externalId: string;
  bankCode: string;
  accountName: string;
  amount: number;
  expiresAt: Date;
}

export interface CreateVirtualAccountResult {
  provider: GatewayProviderName;
  accountNumber: string;
  bankCode: string;
  summary: Record<string, unknown>;
}

export interface QueryDepositStatusParams {
  provider: string | null;
  paymentMethod: string;
  externalId: string | null;
  gatewaySummaryJson: string | null;
}

export interface QueryDepositStatusResult {
  status: GatewayInternalDepositStatus;
  paidAmount?: number;
}

export interface CreateDisbursementParams {
  externalId: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  amount: number;
  description: string;
}

export type CreateDisbursementResult =
  | { ok: true; provider: GatewayProviderName; summary: Record<string, unknown> }
  | { ok: false; error: string };

export interface ValidateBankAccountParams {
  bankCode: string;
  accountNumber: string;
}

export type ValidateBankAccountResult =
  | { supported: false; reason: string }
  | { supported: true; valid: boolean; accountHolderName?: string; reason?: string };

export interface PaymentGatewayAdapter {
  readonly providerName: GatewayProviderName;
  getReadiness(): { ready: boolean; reason?: string };
  createQrisCharge(params: CreateQrisChargeParams): Promise<CreateQrisChargeResult>;
  createVirtualAccount(params: CreateVirtualAccountParams): Promise<CreateVirtualAccountResult>;
  queryDepositStatus(params: QueryDepositStatusParams): Promise<QueryDepositStatusResult>;
  cancelDepositInstruction?(externalId: string): Promise<{ ok: boolean; supported: boolean; reason?: string }>;
  createDisbursement(params: CreateDisbursementParams): Promise<CreateDisbursementResult>;
  queryDisbursementStatus?(externalId: string): Promise<{ status: GatewayInternalDisbursementStatus }>;
  validateBankAccount?(params: ValidateBankAccountParams): Promise<ValidateBankAccountResult>;
  verifyWebhook(params: {
    headers: Headers;
    rawBody: string;
  }): boolean;
  mapDepositStatus(rawStatus: unknown): GatewayInternalDepositStatus;
  mapDisbursementStatus(rawStatus: unknown): GatewayInternalDisbursementStatus;
}
