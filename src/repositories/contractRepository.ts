import { supabase } from '../services/supabase';
import { Contract } from '../types/contract';

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  return Number(value) || 0;
}

function toIsoString(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  return new Date(value as string).toISOString();
}

export function contractToRow(contract: Contract, userId: string) {
  return {
    id: contract.id,
    user_id: userId,
    customer_id: contract.customerId,
    valor_emprestado: contract.valorEmprestado,
    valor_total_receber: contract.valorTotalReceber,
    valor_parcela: contract.valorParcela,
    parcelas_ja_pagas: contract.parcelasJaPagas ?? 0,
    frequencia: contract.frequencia,
    data_inicio: contract.dataInicio,
    data_termino: contract.dataTermino,
    proximo_vencimento: contract.proximoVencimento,
    lucro_esperado: contract.lucroEsperado,
    valor_recebido: contract.valorRecebido,
    saldo_devedor: contract.saldoDevedor,
    parcelas_totais: contract.parcelasTotais,
    parcelas_pagas: contract.parcelasPagas,
    parcelas_restantes: contract.parcelasRestantes,
    status: contract.status,
  };
}

export function rowToContract(row: Record<string, unknown>): Contract {
  return {
    id: row.id as string,
    customerId: row.customer_id as string,
    valorEmprestado: toNumber(row.valor_emprestado),
    valorTotalReceber: toNumber(row.valor_total_receber),
    valorParcela: toNumber(row.valor_parcela),
    parcelasJaPagas: toNumber(row.parcelas_ja_pagas),
    frequencia: row.frequencia as Contract['frequencia'],
    dataInicio: toIsoString(row.data_inicio),
    dataTermino: toIsoString(row.data_termino),
    proximoVencimento: toIsoString(row.proximo_vencimento),
    lucroEsperado: toNumber(row.lucro_esperado),
    valorRecebido: toNumber(row.valor_recebido),
    saldoDevedor: toNumber(row.saldo_devedor),
    parcelasTotais: toNumber(row.parcelas_totais),
    parcelasPagas: toNumber(row.parcelas_pagas),
    parcelasRestantes: toNumber(row.parcelas_restantes),
    status: row.status as Contract['status'],
    historicoPagamentos: [],
  };
}

export async function fetchContracts(userId: string): Promise<Contract[]> {
  const { data, error } = await supabase
    .from('contracts')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []).map(row => rowToContract(row));
}

export async function contractExists(userId: string, contractId: string): Promise<boolean> {
  if (!contractId) {
    return false;
  }

  const { data, error } = await supabase
    .from('contracts')
    .select('id')
    .eq('user_id', userId)
    .eq('id', contractId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data != null;
}

export async function fetchContractById(
  userId: string,
  contractId: string
): Promise<Contract | null> {
  const { data, error } = await supabase
    .from('contracts')
    .select('*')
    .eq('user_id', userId)
    .eq('id', contractId)
    .maybeSingle();

  if (error) throw error;
  return data ? rowToContract(data) : null;
}

export async function upsertContract(contract: Contract, userId: string): Promise<void> {
  const { error } = await supabase
    .from('contracts')
    .upsert(contractToRow(contract, userId));

  if (error) throw error;
}

export async function removeContract(id: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('contracts')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function removeAllContracts(userId: string): Promise<void> {
  const { error } = await supabase
    .from('contracts')
    .delete()
    .eq('user_id', userId);

  if (error) throw error;
}

export async function removeAllCustomers(userId: string): Promise<void> {
  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('user_id', userId);

  if (error) throw error;
}
