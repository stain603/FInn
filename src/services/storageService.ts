import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { Client, Charge, Payment } from '../types';
import { Customer } from '../types/customer';
import { Contract } from '../types/contract';
import { mergeClients, mergeToClient, splitClient } from '../models/clientAdapter';
import {
  fetchCustomers,
  upsertCustomer,
  removeCustomer,
  countContractsByCustomer,
} from '../repositories/customerRepository';
import {
  fetchContracts,
  upsertContract,
  removeContract,
  removeAllContracts,
  removeAllCustomers,
} from '../repositories/contractRepository';
import { fetchLegacyClients } from '../repositories/legacyClientRepository';
import {
  resolveChargeContractId,
  validatePaymentReferences,
} from '../repositories/contractFinancialValidator';
import { migrateLegacyClientData } from './financialMetrics';
import { isMissingTableError } from '../utils/supabaseErrors';

const MIGRATION_FLAG = '@finbolso_data_migrated_v2';

const LOCAL_STORAGE_KEYS = {
  CLIENTS: '@finbolso_clients',
  CHARGES: '@finbolso_charges',
  LOANS: '@finbolso_loans',
  PAYMENTS: '@finbolso_payments',
  AUTH: '@finbolso_auth',
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

async function getUserId(): Promise<string> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error('Usuário não autenticado');
  }

  return user.id;
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  return Number(value) || 0;
}

function toIsoString(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  return new Date(value as string).toISOString();
}

function dueDateKey(value: string): string {
  return toIsoString(value).split('T')[0];
}

function parseCompositeChargeId(
  id: string
): { contractId: string; dueDate: string } | null {
  const match = id.match(/^(.+)-(\d{4}-\d{2}-\d{2})$/);
  if (!match) return null;
  return { contractId: match[1], dueDate: match[2] };
}

// ---------------------------------------------------------------------------
// Charge mappers
// ---------------------------------------------------------------------------

function chargeToRow(charge: Charge, userId: string) {
  return {
    id: charge.id,
    user_id: userId,
    cliente_id: charge.clienteId,
    cliente_nome: charge.clienteNome,
    telefone: charge.telefone ?? null,
    valor: charge.valor,
    data_vencimento: charge.dataVencimento,
    data_pagamento: charge.dataPagamento ?? null,
    status: charge.status,
    parcela: charge.parcela ?? null,
    total_parcelas: charge.totalParcelas ?? null,
  };
}

function rowToCharge(row: Record<string, unknown>): Charge {
  return {
    id: row.id as string,
    clienteId: row.cliente_id as string,
    clienteNome: row.cliente_nome as string,
    telefone: (row.telefone as string) || undefined,
    valor: toNumber(row.valor),
    dataVencimento: toIsoString(row.data_vencimento),
    dataPagamento: row.data_pagamento
      ? toIsoString(row.data_pagamento)
      : undefined,
    status: row.status as Charge['status'],
    parcela: row.parcela != null ? toNumber(row.parcela) : undefined,
    totalParcelas:
      row.total_parcelas != null ? toNumber(row.total_parcelas) : undefined,
  };
}

async function resolveChargeId(charge: Charge): Promise<string> {
  if (isValidUuid(charge.id)) {
    return charge.id;
  }

  const existingId = await findChargeIdByContractAndDueDate(
    charge.clienteId,
    charge.dataVencimento
  );

  if (existingId) {
    return existingId;
  }

  const parsed = parseCompositeChargeId(charge.id);
  if (parsed) {
    const parsedExisting = await findChargeIdByContractAndDueDate(
      parsed.contractId,
      parsed.dueDate
    );
    if (parsedExisting) {
      return parsedExisting;
    }
  }

  return generateId();
}

async function findChargeIdByContractAndDueDate(
  contractId: string,
  dataVencimento: string
): Promise<string | null> {
  const userId = await getUserId();
  const targetDate = dueDateKey(dataVencimento);

  const { data, error } = await supabase
    .from('charges')
    .select('id, data_vencimento')
    .eq('user_id', userId)
    .eq('cliente_id', contractId);

  if (error) {
    throw error;
  }

  const match = (data ?? []).find(
    (row) => dueDateKey(row.data_vencimento) === targetDate
  );

  return match?.id ?? null;
}

async function resolveChargeIdForDelete(id: string): Promise<string | null> {
  if (isValidUuid(id)) {
    return id;
  }

  const parsed = parseCompositeChargeId(id);
  if (!parsed) {
    return null;
  }

  return findChargeIdByContractAndDueDate(parsed.contractId, parsed.dueDate);
}

// ---------------------------------------------------------------------------
// Payment mappers
// ---------------------------------------------------------------------------

function paymentToRow(payment: Payment, userId: string) {
  return {
    id: payment.id,
    user_id: userId,
    charge_id: payment.chargeId,
    cliente_id: payment.clienteId,
    cliente_nome: payment.clienteNome,
    valor: payment.valor,
    data_pagamento: payment.dataPagamento,
    forma_pagamento: payment.formaPagamento ?? null,
  };
}

function rowToPayment(row: Record<string, unknown>): Payment {
  return {
    id: row.id as string,
    chargeId: row.charge_id as string,
    clienteId: row.cliente_id as string,
    clienteNome: row.cliente_nome as string,
    valor: toNumber(row.valor),
    dataPagamento: toIsoString(row.data_pagamento),
    formaPagamento: (row.forma_pagamento as string) || undefined,
  };
}

// ---------------------------------------------------------------------------
// One-time migration from AsyncStorage
// ---------------------------------------------------------------------------

export async function migrateLocalDataIfNeeded(): Promise<void> {
  const migrated = await AsyncStorage.getItem(MIGRATION_FLAG);
  if (migrated === 'true') {
    return;
  }

  const userId = await getUserId();

  const [clientsJson, chargesJson, paymentsJson] = await Promise.all([
    AsyncStorage.getItem(LOCAL_STORAGE_KEYS.CLIENTS),
    AsyncStorage.getItem(LOCAL_STORAGE_KEYS.CHARGES),
    AsyncStorage.getItem(LOCAL_STORAGE_KEYS.PAYMENTS),
  ]);

  const localClients: Client[] = clientsJson ? JSON.parse(clientsJson) : [];
  const localCharges: Charge[] = chargesJson ? JSON.parse(chargesJson) : [];
  const localPayments: Payment[] = paymentsJson ? JSON.parse(paymentsJson) : [];

  if (
    localClients.length === 0 &&
    localCharges.length === 0 &&
    localPayments.length === 0
  ) {
    await AsyncStorage.setItem(MIGRATION_FLAG, 'true');
    return;
  }

  const contractIdMap = new Map<string, string>();

  for (const rawClient of localClients) {
    const client = migrateLegacyClientData(rawClient);
    const contractId = generateId();
    const customerId = generateId();
    contractIdMap.set(client.id, contractId);

    const { customer, contract } = splitClient({
      ...client,
      id: contractId,
      customerId,
    });

    await upsertCustomer(customer, userId);
    await upsertContract(contract, userId);
  }

  const chargeIdMap = new Map<string, string>();

  for (const charge of localCharges) {
    const newContractId = contractIdMap.get(charge.clienteId);
    if (!newContractId) {
      continue;
    }

    const newChargeId = generateId();
    chargeIdMap.set(charge.id, newChargeId);

    const saved = await saveCharge({
      ...charge,
      id: newChargeId,
      clienteId: newContractId,
    });

    if (!saved) {
      chargeIdMap.delete(charge.id);
    }
  }

  for (const payment of localPayments) {
    const newContractId = contractIdMap.get(payment.clienteId);
    const newChargeId = chargeIdMap.get(payment.chargeId);

    if (!newContractId || !newChargeId) {
      continue;
    }

    const saved = await savePayment({
      ...payment,
      id: generateId(),
      clienteId: newContractId,
      chargeId: newChargeId,
    });

    if (!saved) {
      continue;
    }
  }

  await AsyncStorage.multiRemove([
    LOCAL_STORAGE_KEYS.CLIENTS,
    LOCAL_STORAGE_KEYS.CHARGES,
    LOCAL_STORAGE_KEYS.LOANS,
    LOCAL_STORAGE_KEYS.PAYMENTS,
    LOCAL_STORAGE_KEYS.AUTH,
  ]);

  await AsyncStorage.setItem(MIGRATION_FLAG, 'true');
}

// ---------------------------------------------------------------------------
// Migração da tabela legada `clients` → customers + contracts
// Preserva o UUID do contrato para manter charges/payments vinculados.
// ---------------------------------------------------------------------------

async function fetchCustomersSafe(userId: string): Promise<Customer[]> {
  try {
    return await fetchCustomers(userId);
  } catch (error) {
    if (isMissingTableError(error)) {
      return [];
    }
    throw error;
  }
}

async function fetchContractsSafe(userId: string): Promise<Contract[]> {
  try {
    return await fetchContracts(userId);
  } catch (error) {
    if (isMissingTableError(error)) {
      return [];
    }
    throw error;
  }
}

function deriveFromLegacyClients(legacyClients: Client[]): {
  customers: Customer[];
  contracts: Contract[];
} {
  const customers: Customer[] = [];
  const contracts: Contract[] = [];

  for (const rawClient of legacyClients) {
    const client = migrateLegacyClientData(rawClient);
    const { customer, contract } = splitClient(client);
    customers.push(customer);
    contracts.push(contract);
  }

  return { customers, contracts };
}

function backfillMissingCustomers(
  customers: Customer[],
  contracts: Contract[],
  legacyClients: Client[]
): Customer[] {
  const customerMap = new Map(customers.map(customer => [customer.id, customer]));
  const legacyByContractId = new Map(legacyClients.map(client => [client.id, client]));
  const result = [...customers];

  for (const contract of contracts) {
    const customerId = contract.customerId;
    if (!customerId || customerMap.has(customerId)) {
      continue;
    }

    const legacy = legacyByContractId.get(contract.id);
    if (!legacy) {
      continue;
    }

    const client = migrateLegacyClientData(legacy);
    const customer: Customer = {
      id: customerId,
      nome: client.nome,
      telefone: client.telefone,
      endereco: client.endereco,
      observacao: client.observacao,
    };

    result.push(customer);
    customerMap.set(customer.id, customer);
  }

  return result;
}

async function migrateLegacyClientBatch(
  userId: string,
  legacyClients: Client[]
): Promise<number> {
  if (legacyClients.length === 0) {
    return 0;
  }

  const existingContracts = await fetchContractsSafe(userId);
  const existingContractIds = new Set(existingContracts.map(contract => contract.id));
  const toMigrate = legacyClients.filter(client => !existingContractIds.has(client.id));

  if (toMigrate.length === 0) {
    return 0;
  }

  for (const rawClient of toMigrate) {
    const client = migrateLegacyClientData(rawClient);
    const customerId = generateId();
    const contractId = client.id;

    const { customer, contract } = splitClient({
      ...client,
      id: contractId,
      customerId,
    });

    await upsertCustomer(customer, userId);
    await upsertContract(contract, userId);
  }

  return toMigrate.length;
}

export async function migrateSupabaseClientsTableIfNeeded(): Promise<number> {
  const userId = await getUserId();
  const legacyClients = await fetchLegacyClients(userId);
  return migrateLegacyClientBatch(userId, legacyClients);
}

export async function loadCustomersAndContracts(): Promise<{
  customers: Customer[];
  contracts: Contract[];
}> {
  const userId = await getUserId();
  const legacyClients = await fetchLegacyClients(userId);

  if (legacyClients.length > 0) {
    try {
      await migrateLegacyClientBatch(userId, legacyClients);
    } catch (error) {
      console.warn('Falha ao migrar clients legados para customers/contracts:', error);
    }
  }

  let customers = await fetchCustomersSafe(userId);
  let contracts = await fetchContractsSafe(userId);

  if (customers.length === 0 && contracts.length === 0 && legacyClients.length > 0) {
    return deriveFromLegacyClients(legacyClients);
  }

  if (legacyClients.length > 0) {
    customers = backfillMissingCustomers(customers, contracts, legacyClients);
  }

  return { customers, contracts };
}

// ---------------------------------------------------------------------------
// Customer operations
// ---------------------------------------------------------------------------

export const getCustomers = async (): Promise<Customer[]> => {
  const userId = await getUserId();
  return fetchCustomers(userId);
};

export const saveCustomer = async (customer: Customer): Promise<void> => {
  const userId = await getUserId();
  const id = isValidUuid(customer.id) ? customer.id : generateId();
  await upsertCustomer({ ...customer, id }, userId);
};

export const deleteCustomer = async (id: string): Promise<void> => {
  const userId = await getUserId();
  await removeCustomer(id, userId);
};

// ---------------------------------------------------------------------------
// Contract operations
// ---------------------------------------------------------------------------

export const getContracts = async (): Promise<Contract[]> => {
  const userId = await getUserId();
  return fetchContracts(userId);
};

export const saveContract = async (contract: Contract): Promise<void> => {
  const userId = await getUserId();
  const id = isValidUuid(contract.id) ? contract.id : generateId();
  await upsertContract({ ...contract, id }, userId);
};

export const deleteContract = async (id: string): Promise<void> => {
  const userId = await getUserId();
  await removeContract(id, userId);
};

// ---------------------------------------------------------------------------
// Composite Client operations (view layer — compatibilidade com telas)
// ---------------------------------------------------------------------------

export const getClients = async (): Promise<Client[]> => {
  const userId = await getUserId();
  const [customers, contracts] = await Promise.all([
    fetchCustomers(userId),
    fetchContracts(userId),
  ]);
  return mergeClients(customers, contracts);
};

export const saveClient = async (client: Client): Promise<void> => {
  const userId = await getUserId();
  const contractId = isValidUuid(client.id) ? client.id : generateId();
  const customerId = client.customerId && isValidUuid(client.customerId)
    ? client.customerId
    : generateId();

  const { customer, contract } = splitClient({
    ...client,
    id: contractId,
    customerId,
  });

  await upsertCustomer(customer, userId);
  await upsertContract(contract, userId);
};

export const deleteClient = async (id: string): Promise<void> => {
  const userId = await getUserId();

  const contracts = await fetchContracts(userId);
  const contract = contracts.find(item => item.id === id);
  if (!contract) {
    return;
  }

  await removeContract(id, userId);

  if (contract.customerId) {
    const remaining = await countContractsByCustomer(contract.customerId, userId);
    if (remaining === 0) {
      await removeCustomer(contract.customerId, userId);
    }
  }
};

// ---------------------------------------------------------------------------
// Charge operations
// ---------------------------------------------------------------------------

export const getCharges = async (): Promise<Charge[]> => {
  const userId = await getUserId();

  const { data, error } = await supabase
    .from('charges')
    .select('*')
    .eq('user_id', userId)
    .order('data_vencimento', { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => rowToCharge(row));
};

export const saveCharge = async (charge: Charge): Promise<boolean> => {
  const userId = await getUserId();

  const contractId = await resolveChargeContractId(userId, charge);
  if (!contractId) {
    console.warn(
      'Cobrança não salva: contrato inexistente.',
      charge.clienteNome,
      charge.clienteId
    );
    return false;
  }

  const chargeForStorage: Charge = {
    ...charge,
    clienteId: contractId,
  };

  const id = await resolveChargeId(chargeForStorage);

  const { error } = await supabase
    .from('charges')
    .upsert(chargeToRow({ ...chargeForStorage, id }, userId), { onConflict: 'id' });

  if (error) {
    if (error.code === '42501') {
      console.error(
        'RLS bloqueou cobrança. Verifique se o contrato existe em public.contracts e se as políticas RLS estão atualizadas.',
        { contractId, chargeId: id }
      );
    }
    throw error;
  }

  return true;
};

export const deleteCharge = async (id: string): Promise<void> => {
  const userId = await getUserId();
  const resolvedId = (await resolveChargeIdForDelete(id)) ?? id;

  const { error } = await supabase
    .from('charges')
    .delete()
    .eq('id', resolvedId)
    .eq('user_id', userId);

  if (error) {
    throw error;
  }
};

// ---------------------------------------------------------------------------
// Payment operations
// ---------------------------------------------------------------------------

export const getPayments = async (): Promise<Payment[]> => {
  const userId = await getUserId();

  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', userId)
    .order('data_pagamento', { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => rowToPayment(row));
};

export const savePayment = async (payment: Payment): Promise<boolean> => {
  const userId = await getUserId();
  const id = isValidUuid(payment.id) ? payment.id : generateId();

  const isValid = await validatePaymentReferences(userId, payment);
  if (!isValid) {
    console.warn(
      'Pagamento não salvo: contrato ou cobrança inválidos.',
      payment.clienteNome,
      payment.clienteId,
      payment.chargeId
    );
    return false;
  }

  const { error } = await supabase
    .from('payments')
    .upsert(paymentToRow({ ...payment, id }, userId));

  if (error) {
    throw error;
  }

  return true;
};

export const deletePayment = async (id: string): Promise<void> => {
  const userId = await getUserId();

  const { error } = await supabase
    .from('payments')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    throw error;
  }
};

// ---------------------------------------------------------------------------
// Clear all data (for testing/reset)
// ---------------------------------------------------------------------------

export const clearAllData = async (): Promise<void> => {
  const userId = await getUserId();

  await removeAllContracts(userId);
  await removeAllCustomers(userId);
};

export { mergeToClient, splitClient, mergeClients };
