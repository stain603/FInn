import { supabase } from '../services/supabase';
import { Client } from '../types';

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  return Number(value) || 0;
}

function toIsoString(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  return new Date(value as string).toISOString();
}

export function rowToLegacyClient(row: Record<string, unknown>): Client {
  return {
    id: row.id as string,
    nome: row.nome as string,
    telefone: row.telefone as string,
    endereco: (row.endereco as string) || undefined,
    observacao: (row.observacao as string) || undefined,
    valorEmprestado: toNumber(row.valor_emprestado),
    valorTotalReceber: toNumber(row.valor_total_receber),
    valorParcela: toNumber(row.valor_parcela),
    parcelasJaPagas: toNumber(row.parcelas_ja_pagas),
    frequencia: row.frequencia as Client['frequencia'],
    dataInicio: toIsoString(row.data_inicio),
    dataTermino: toIsoString(row.data_termino),
    proximoVencimento: toIsoString(row.proximo_vencimento),
    lucroEsperado: toNumber(row.lucro_esperado),
    valorRecebido: toNumber(row.valor_recebido),
    saldoDevedor: toNumber(row.saldo_devedor),
    parcelasTotais: toNumber(row.parcelas_totais),
    parcelasPagas: toNumber(row.parcelas_pagas),
    parcelasRestantes: toNumber(row.parcelas_restantes),
    status: row.status as Client['status'],
    historicoPagamentos: [],
  };
}

export async function fetchLegacyClients(userId: string): Promise<Client[]> {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) {
    // Tabela legada ausente ou indisponível — ignorar silenciosamente.
    if (error.code === '42P01' || error.message?.includes('does not exist')) {
      return [];
    }
    throw error;
  }

  return (data ?? []).map(row => rowToLegacyClient(row));
}
