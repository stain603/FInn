import { Charge, Payment } from '../types';
import { supabase } from '../services/supabase';
import { contractExists } from './contractRepository';

export async function resolveChargeContractId(
  userId: string,
  charge: Pick<Charge, 'clienteId'>
): Promise<string | null> {
  const contractId = charge.clienteId?.trim();
  if (!contractId) {
    return null;
  }

  const exists = await contractExists(userId, contractId);
  return exists ? contractId : null;
}

export async function validatePaymentReferences(
  userId: string,
  payment: Pick<Payment, 'clienteId' | 'chargeId'>
): Promise<boolean> {
  const contractId = payment.clienteId?.trim();
  if (!contractId || !(await contractExists(userId, contractId))) {
    return false;
  }

  const { data: charge, error } = await supabase
    .from('charges')
    .select('id, cliente_id')
    .eq('id', payment.chargeId)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return charge != null && charge.cliente_id === contractId;
}
