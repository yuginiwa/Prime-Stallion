'use server';

import { revalidatePath } from 'next/cache';
import {
  ALLOWED_RECEIPT_MIMES,
  MAX_RECEIPT_BYTES,
  createAccountSchema,
  createProjectSchema,
  createTransactionSchema,
  parsePhpToCents,
  updateUserRoleSchema,
  voidTransactionSchema,
  type ProjectStatus,
} from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type ActionResult = {
  ok: boolean;
  message: string;
};

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export async function createTransactionAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/transactions',
  });

  const parsed = createTransactionSchema.safeParse({
    txn_date: String(formData.get('txn_date') ?? ''),
    due_date: String(formData.get('due_date') ?? ''),
    txn_type: String(formData.get('txn_type') ?? 'outflow'),
    status: String(formData.get('status') ?? 'cleared'),
    amount: String(formData.get('amount') ?? ''),
    account_id: String(formData.get('account_id') ?? ''),
    counterpart_account_id: String(formData.get('counterpart_account_id') ?? ''),
    project_id: String(formData.get('project_id') ?? ''),
    category_id: String(formData.get('category_id') ?? ''),
    payment_method: String(formData.get('payment_method') ?? 'bank_transfer'),
    reference_no: String(formData.get('reference_no') ?? ''),
    counterparty: String(formData.get('counterparty') ?? ''),
    description: String(formData.get('description') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? 'Please check the transaction fields.',
    };
  }

  const amountCents = parsePhpToCents(parsed.data.amount, false, false);
  if (amountCents === null) {
    return { ok: false, message: 'Enter a valid positive PHP amount.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { ok: false, message: 'Database connection is not configured.' };
  }

  // Optional receipt upload into private bucket
  let receiptPath: string | null = null;
  const receiptEntry = formData.get('receipt');
  if (receiptEntry instanceof File && receiptEntry.size > 0) {
    if (receiptEntry.size > MAX_RECEIPT_BYTES) {
      return { ok: false, message: 'Receipt file exceeds the 5 MB maximum limit.' };
    }
    if (!ALLOWED_RECEIPT_MIMES.includes(receiptEntry.type as (typeof ALLOWED_RECEIPT_MIMES)[number])) {
      return { ok: false, message: 'Receipt must be a JPEG, PNG, WebP image, or PDF document.' };
    }
    const ext = MIME_TO_EXT[receiptEntry.type] ?? 'bin';
    const objectKey = `${session.userId}/${crypto.randomUUID()}.${ext}`;
    const bytes = new Uint8Array(await receiptEntry.arrayBuffer());
    const { error: uploadError } = await supabase.storage
      .from('cashflow-receipts')
      .upload(objectKey, bytes, { contentType: receiptEntry.type, upsert: false });

    if (uploadError) {
      return { ok: false, message: 'Could not upload receipt file. Please try again.' };
    }
    receiptPath = objectKey;
  }

  const isTransfer = parsed.data.txn_type === 'transfer';

  const { error } = await supabase.from('transactions').insert({
    txn_date: parsed.data.txn_date,
    due_date: parsed.data.due_date,
    txn_type: parsed.data.txn_type,
    status: parsed.data.status,
    amount_cents: amountCents,
    account_id: parsed.data.account_id,
    counterpart_account_id: isTransfer ? parsed.data.counterpart_account_id : null,
    project_id: isTransfer ? null : parsed.data.project_id,
    category_id: isTransfer ? null : parsed.data.category_id,
    payment_method: parsed.data.payment_method,
    reference_no: parsed.data.reference_no,
    counterparty: parsed.data.counterparty,
    description: parsed.data.description,
    receipt_path: receiptPath,
    created_by: session.userId,
  });

  if (error) {
    if (receiptPath) {
      await supabase.storage.from('cashflow-receipts').remove([receiptPath]);
    }
    return { ok: false, message: `Could not record entry: ${error.message}` };
  }

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: 'Transaction recorded.' };
}

export async function markTransactionClearedAction(id: string): Promise<ActionResult> {
  await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/transactions',
  });

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return { ok: false, message: 'Invalid transaction ID.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { error } = await supabase
    .from('transactions')
    .update({ status: 'cleared' })
    .eq('id', id)
    .eq('status', 'pending');

  if (error) {
    return { ok: false, message: 'Could not mark transaction as cleared.' };
  }

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: 'Marked as cleared.' };
}

export async function voidTransactionAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/transactions',
  });

  const parsed = voidTransactionSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    void_reason: String(formData.get('void_reason') ?? ''),
  });

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? 'Provide a valid reason to void this entry.',
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { error } = await supabase
    .from('transactions')
    .update({
      status: 'void',
      void_reason: parsed.data.void_reason,
      voided_by: session.userId,
      voided_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.id)
    .neq('status', 'void');

  if (error) {
    return { ok: false, message: 'Could not void transaction.' };
  }

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: 'Transaction voided and logged.' };
}

export async function createAccountAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/accounts',
  });

  const parsed = createAccountSchema.safeParse({
    name: String(formData.get('name') ?? ''),
    account_type: String(formData.get('account_type') ?? 'bank'),
    account_last4: String(formData.get('account_last4') ?? ''),
    opening_balance: String(formData.get('opening_balance') ?? '0'),
    opening_date: String(formData.get('opening_date') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check account fields.' };
  }

  const openingCents = parsePhpToCents(parsed.data.opening_balance, true, true);
  if (openingCents === null) {
    return { ok: false, message: 'Enter a valid PHP opening balance.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: inserted, error } = await supabase
    .from('accounts')
    .insert({
      name: parsed.data.name,
      account_type: parsed.data.account_type,
      account_last4: parsed.data.account_last4,
      opening_balance_cents: openingCents,
      opening_date: parsed.data.opening_date,
      created_by: session.userId,
    })
    .select('id, name, account_type, opening_balance_cents')
    .single();

  if (error) {
    return { ok: false, message: `Could not add account: ${error.message}` };
  }

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'account_change',
    entity_table: 'accounts',
    entity_id: inserted.id,
    after_data: inserted,
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: `Account "${parsed.data.name}" created.` };
}

export async function toggleArchiveAccountAction(id: string, archive: boolean): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/accounts',
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { error } = await supabase
    .from('accounts')
    .update({ is_archived: archive })
    .eq('id', id);

  if (error) return { ok: false, message: 'Could not update account status.' };

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'account_change',
    entity_table: 'accounts',
    entity_id: id,
    after_data: { is_archived: archive },
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: archive ? 'Account archived.' : 'Account restored.' };
}

export async function createProjectAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/projects',
  });

  const parsed = createProjectSchema.safeParse({
    code: String(formData.get('code') ?? ''),
    name: String(formData.get('name') ?? ''),
    client_name: String(formData.get('client_name') ?? ''),
    location: String(formData.get('location') ?? ''),
    project_type: String(formData.get('project_type') ?? 'build'),
    status: String(formData.get('status') ?? 'active'),
    contract_amount: String(formData.get('contract_amount') ?? '0'),
    budget: String(formData.get('budget') ?? '0'),
    retention_pct: formData.get('retention_pct') ?? 0,
    start_date: String(formData.get('start_date') ?? ''),
    target_end_date: String(formData.get('target_end_date') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check project fields.' };
  }

  const contractCents = parsePhpToCents(parsed.data.contract_amount || '0', true, false);
  const budgetCents = parsePhpToCents(parsed.data.budget || '0', true, false);
  if (contractCents === null || budgetCents === null) {
    return { ok: false, message: 'Enter valid non-negative PHP amounts for contract and budget.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: inserted, error } = await supabase
    .from('cf_projects')
    .insert({
      code: parsed.data.code.toUpperCase(),
      name: parsed.data.name,
      client_name: parsed.data.client_name,
      location: parsed.data.location,
      project_type: parsed.data.project_type,
      status: parsed.data.status,
      contract_amount_cents: contractCents,
      budget_cents: budgetCents,
      retention_pct: parsed.data.retention_pct,
      start_date: parsed.data.start_date,
      target_end_date: parsed.data.target_end_date,
      created_by: session.userId,
    })
    .select('id, code, name, contract_amount_cents, budget_cents')
    .single();

  if (error) {
    return { ok: false, message: `Could not create project: ${error.message}` };
  }

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'project_change',
    entity_table: 'cf_projects',
    entity_id: inserted.id,
    after_data: inserted,
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: `Project "${parsed.data.name}" added.` };
}

export async function updateProjectStatusAction(
  id: string,
  status: ProjectStatus,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/projects',
  });

  if (!['active', 'completed', 'on_hold'].includes(status)) {
    return { ok: false, message: 'Invalid project status.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { error } = await supabase.from('cf_projects').update({ status }).eq('id', id);
  if (error) return { ok: false, message: 'Could not update project status.' };

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'project_change',
    entity_table: 'cf_projects',
    entity_id: id,
    after_data: { status },
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: 'Project status updated.' };
}

export async function updateUserRoleAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/admin',
  });

  const parsed = updateUserRoleSchema.safeParse({
    user_id: String(formData.get('user_id') ?? ''),
    role: String(formData.get('role') ?? 'viewer'),
    is_active: formData.get('is_active') === 'true',
  });

  if (!parsed.success) {
    return { ok: false, message: 'Invalid user update request.' };
  }

  if (parsed.data.user_id === session.userId && (!parsed.data.is_active || parsed.data.role !== 'admin')) {
    return { ok: false, message: 'You cannot demote or deactivate your own active admin account.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: before } = await supabase
    .from('user_profiles')
    .select('role, is_active')
    .eq('id', parsed.data.user_id)
    .maybeSingle();

  const { error } = await supabase
    .from('user_profiles')
    .update({ role: parsed.data.role, is_active: parsed.data.is_active })
    .eq('id', parsed.data.user_id);

  if (error) return { ok: false, message: 'Could not update member access.' };

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'role_change',
    entity_table: 'user_profiles',
    entity_id: parsed.data.user_id,
    before_data: before,
    after_data: { role: parsed.data.role, is_active: parsed.data.is_active },
  });

  revalidatePath('/cashflow/admin');
  return { ok: true, message: 'User access updated.' };
}
