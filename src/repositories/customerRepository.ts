import { supabase } from '../services/supabase';
import { Customer } from '../types/customer';

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  return Number(value) || 0;
}

export function customerToRow(customer: Customer, userId: string) {
  return {
    id: customer.id,
    user_id: userId,
    nome: customer.nome,
    telefone: customer.telefone,
    endereco: customer.endereco ?? null,
    observacao: customer.observacao ?? null,
  };
}

export function rowToCustomer(row: Record<string, unknown>): Customer {
  return {
    id: row.id as string,
    nome: row.nome as string,
    telefone: row.telefone as string,
    endereco: (row.endereco as string) || undefined,
    observacao: (row.observacao as string) || undefined,
  };
}

export async function fetchCustomers(userId: string): Promise<Customer[]> {
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data ?? []).map(row => rowToCustomer(row));
}

export async function fetchCustomerById(
  userId: string,
  customerId: string
): Promise<Customer | null> {
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('user_id', userId)
    .eq('id', customerId)
    .maybeSingle();

  if (error) throw error;
  return data ? rowToCustomer(data) : null;
}

export async function upsertCustomer(customer: Customer, userId: string): Promise<void> {
  const { error } = await supabase
    .from('customers')
    .upsert(customerToRow(customer, userId));

  if (error) throw error;
}

export async function removeCustomer(id: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function countContractsByCustomer(
  customerId: string,
  userId: string
): Promise<number> {
  const { count, error } = await supabase
    .from('contracts')
    .select('id', { count: 'exact', head: true })
    .eq('customer_id', customerId)
    .eq('user_id', userId);

  if (error) throw error;
  return count ?? 0;
}

export { toNumber };
