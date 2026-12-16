'use server';

import { revalidatePath } from 'next/cache';
import {
  ALLOWED_RECEIPT_MIMES,
  MAX_RECEIPT_BYTES,
  archiveProjectSchema,
  checkAccountArchivable,
  checkProjectArchivable,
  computeAccountBalances,
  computeProjectPositions,
  createAccountSchema,
  createOpenItemSchema,
  createProjectSchema,
  createTransactionSchema,
  parsePhpToCents,
  releaseRetentionSchema,
  rescheduleDateSchema,
  updateUserRoleSchema,
  voidTransactionSchema,
  type AccountRow,
  type ProjectRow,
  type ProjectStatus,
  type TransactionRow,
} from '@/domain/cashflow';
import { requireCashflowSession } from '@/lib/cashflow/auth';
import { getManilaTodayIso } from '@/lib/cashflow/dal';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export type ActionResult = {
  ok: boolean;
  message: string;
  createdId?: string;
  projectId?: string;
  reference?: string;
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
    expected_date: String(formData.get('expected_date') ?? ''),
    cleared_date: String(formData.get('cleared_date') ?? ''),
    txn_type: String(formData.get('txn_type') ?? 'outflow'),
    status: String(formData.get('status') ?? 'cleared'),
    amount: String(formData.get('amount') ?? ''),
    account_id: String(formData.get('account_id') ?? ''),
    counterpart_account_id: String(formData.get('counterpart_account_id') ?? ''),
    project_id: String(formData.get('project_id') ?? ''),
    category_id: String(formData.get('category_id') ?? ''),
    open_item_id: String(formData.get('open_item_id') ?? ''),
    submission_key: String(formData.get('submission_key') ?? ''),
    is_capital_or_financing: formData.get('is_capital_or_financing') === 'true',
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

  // Idempotency check on retry (A10, A14)
  if (parsed.data.submission_key) {
    const { data: existing } = await supabase
      .from('transactions')
      .select('id, reference_no')
      .eq('created_by', session.userId)
      .eq('submission_key', parsed.data.submission_key)
      .maybeSingle();

    if (existing) {
      return {
        ok: true,
        createdId: existing.id,
        reference: existing.reference_no || existing.id.slice(0, 8).toUpperCase(),
        message: 'Entry was already saved (duplicate retry prevented).',
      };
    }
  }

  // Optional private receipt upload — validate before DB write so failed uploads never create duplicate postings
  let receiptPath: string | null = null;
  const receiptEntry = formData.get('receipt');
  if (receiptEntry instanceof File && receiptEntry.size > 0) {
    if (receiptEntry.size > MAX_RECEIPT_BYTES) {
      return { ok: false, message: 'Receipt file exceeds the 5 MB limit. Your form details were kept.' };
    }
    if (
      !ALLOWED_RECEIPT_MIMES.includes(
        receiptEntry.type as (typeof ALLOWED_RECEIPT_MIMES)[number],
      )
    ) {
      return {
        ok: false,
        message: 'Receipt must be a JPEG, PNG, WebP image, or PDF document.',
      };
    }
    const ext = MIME_TO_EXT[receiptEntry.type] ?? 'bin';
    const objectKey = `${session.userId}/${crypto.randomUUID()}.${ext}`;
    const bytes = new Uint8Array(await receiptEntry.arrayBuffer());
    const { error: uploadError } = await supabase.storage
      .from('cashflow-receipts')
      .upload(objectKey, bytes, { contentType: receiptEntry.type, upsert: false });

    if (uploadError) {
      return {
        ok: false,
        message: 'Receipt upload failed. Your details are still here — please retry.',
      };
    }
    receiptPath = objectKey;
  }

  const isTransfer = parsed.data.txn_type === 'transfer';
  const clearedDate =
    parsed.data.status === 'cleared'
      ? parsed.data.cleared_date || parsed.data.txn_date
      : null;

  // Detect capital/financing inflows cleanly even if checkbox wasn't explicitly set
  let isFinancing = Boolean(parsed.data.is_capital_or_financing);
  if (!isTransfer && parsed.data.txn_type === 'inflow' && parsed.data.category_id && !isFinancing) {
    const { data: cat } = await supabase
      .from('categories')
      .select('name')
      .eq('id', parsed.data.category_id)
      .maybeSingle();
    if (cat?.name && /capital|owner|loan|financing/i.test(cat.name)) {
      isFinancing = true;
    }
  }

  const insertPayload: Record<string, unknown> = {
    txn_date: parsed.data.txn_date,
    due_date: parsed.data.due_date,
    expected_date: parsed.data.expected_date,
    cleared_date: clearedDate,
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
    submission_key: parsed.data.submission_key,
    is_capital_or_financing: isFinancing,
    created_by: session.userId,
  };

  let { data: inserted, error } = await supabase
    .from('transactions')
    .insert(insertPayload)
    .select('id, reference_no')
    .single();

  // Graceful fallback if v2 columns aren't migrated yet
  if (error && /column .* does not exist/i.test(error.message)) {
    delete insertPayload.expected_date;
    delete insertPayload.cleared_date;
    delete insertPayload.submission_key;
    delete insertPayload.is_capital_or_financing;
    const retry = await supabase
      .from('transactions')
      .insert(insertPayload)
      .select('id, reference_no')
      .single();
    inserted = retry.data;
    error = retry.error;
  }

  if (error || !inserted) {
    if (receiptPath) {
      await supabase.storage.from('cashflow-receipts').remove([receiptPath]);
    }
    return { ok: false, message: `Could not record entry: ${error?.message ?? 'Unknown error'}` };
  }

  // If linked to an open item and cleared, atomically allocate the settlement (A05)
  if (parsed.data.open_item_id && parsed.data.status === 'cleared') {
    const { error: settleErr } = await supabase.rpc('cf_allocate_settlement', {
      p_open_item_id: parsed.data.open_item_id,
      p_transaction_id: inserted.id,
      p_allocated_cents: amountCents,
    });
    if (settleErr) {
      return {
        ok: false,
        createdId: inserted.id,
        message: `Transaction posted, but settlement allocation failed: ${settleErr.message}`,
      };
    }
  }

  // Clean up optional draft if created from a saved draft
  const draftId = String(formData.get('draft_id') ?? '');
  if (/^[0-9a-f-]{36}$/i.test(draftId)) {
    await supabase.from('transaction_drafts').delete().eq('id', draftId).eq('created_by', session.userId);
  }

  // Try reading permanent TX-XXXXXX entry_ref if migration 008 is active
  let entryRef: string | null = null;
  const refLookup = await supabase
    .from('transactions')
    .select('entry_ref')
    .eq('id', inserted.id)
    .maybeSingle<{ entry_ref?: string | null }>();
  if (!refLookup.error && refLookup.data?.entry_ref) {
    entryRef = refLookup.data.entry_ref;
  }

  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    createdId: inserted.id,
    reference: entryRef || inserted.reference_no || inserted.id.slice(0, 8).toUpperCase(),
    message: parsed.data.open_item_id
      ? 'Payment saved and applied to open item.'
      : 'Entry saved to ledger.',
  };
}

export async function markTransactionClearedAction(
  id: string,
  clearedDate?: string,
): Promise<ActionResult> {
  await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/transactions',
  });

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return { ok: false, message: 'Invalid transaction ID.' };
  }

  const effectiveClearDate =
    clearedDate && /^\d{4}-\d{2}-\d{2}$/.test(clearedDate) ? clearedDate : getManilaTodayIso();

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  let { error } = await supabase
    .from('transactions')
    .update({ status: 'cleared', cleared_date: effectiveClearDate })
    .eq('id', id)
    .eq('status', 'pending');

  if (error && /cleared_date/i.test(error.message)) {
    const fallback = await supabase
      .from('transactions')
      .update({ status: 'cleared' })
      .eq('id', id)
      .eq('status', 'pending');
    error = fallback.error;
  }

  if (error) {
    return {
      ok: false,
      message: 'Could not mark cleared. Encoders can only clear their own pending entries.',
    };
  }

  revalidatePath('/cashflow', 'layout');
  return { ok: true, message: `Cleared on ${effectiveClearDate}.` };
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
  return { ok: true, message: 'Transaction voided, allocations reversed, and event audited.' };
}

export async function createOpenItemAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/projects',
  });

  const parsed = createOpenItemSchema.safeParse({
    project_id: String(formData.get('project_id') ?? ''),
    direction: String(formData.get('direction') ?? 'receivable'),
    item_kind: String(formData.get('item_kind') ?? 'billing'),
    title: String(formData.get('title') ?? ''),
    counterparty: String(formData.get('counterparty') ?? ''),
    reference_no: String(formData.get('reference_no') ?? ''),
    gross_amount: String(formData.get('gross_amount') ?? ''),
    retention_withheld: String(formData.get('retention_withheld') ?? '0'),
    due_date: String(formData.get('due_date') ?? ''),
    expected_date: String(formData.get('expected_date') ?? ''),
    notes: String(formData.get('notes') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check billing/bill details.' };
  }

  const grossCents = parsePhpToCents(parsed.data.gross_amount, false, false)!;
  const retentionCents = parsePhpToCents(parsed.data.retention_withheld || '0', true, false)!;

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: inserted, error } = await supabase
    .from('open_items')
    .insert({
      project_id: parsed.data.project_id,
      direction: parsed.data.direction,
      item_kind: parsed.data.item_kind,
      title: parsed.data.title,
      counterparty: parsed.data.counterparty,
      reference_no: parsed.data.reference_no,
      gross_amount_cents: grossCents,
      retention_withheld_cents: retentionCents,
      due_date: parsed.data.due_date,
      expected_date: parsed.data.expected_date,
      notes: parsed.data.notes,
      created_by: session.userId,
    })
    .select('id, title, gross_amount_cents')
    .single();

  if (error) {
    return {
      ok: false,
      message: `Could not create open item (run 002_cashflow_v2_workflows.sql if missing): ${error.message}`,
    };
  }

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'create',
    entity_table: 'open_items',
    entity_id: inserted.id,
    after_data: inserted,
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, createdId: inserted.id, message: `"${parsed.data.title}" added to open schedule.` };
}

export async function rescheduleExpectedDateAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow',
  });

  const parsed = rescheduleDateSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    kind: String(formData.get('kind') ?? 'open_item'),
    expected_date: String(formData.get('expected_date') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Choose a valid revised date.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const table = parsed.data.kind === 'open_item' ? 'open_items' : 'transactions';
  const { error } = await supabase
    .from(table)
    .update({ expected_date: parsed.data.expected_date })
    .eq('id', parsed.data.id);

  if (error) {
    return { ok: false, message: `Could not save revised date: ${error.message}` };
  }

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'reschedule',
    entity_table: table,
    entity_id: parsed.data.id,
    after_data: { expected_date: parsed.data.expected_date },
  });

  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    message: `Revised expected date set to ${parsed.data.expected_date} (original due date preserved).`,
  };
}

export async function releaseRetentionAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/projects',
  });

  const parsed = releaseRetentionSchema.safeParse({
    open_item_id: String(formData.get('open_item_id') ?? ''),
    release_amount: String(formData.get('release_amount') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Enter a valid release amount.' };
  }

  const releaseCents = parsePhpToCents(parsed.data.release_amount, false, false);
  if (releaseCents === null) {
    return { ok: false, message: 'Enter a valid positive PHP retention release amount.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: item } = await supabase
    .from('open_items')
    .select('id, retention_withheld_cents, retention_released_cents')
    .eq('id', parsed.data.open_item_id)
    .maybeSingle();

  if (!item) return { ok: false, message: 'Billing item not found.' };

  const remainingWithheld = item.retention_withheld_cents - item.retention_released_cents;
  if (releaseCents > remainingWithheld) {
    return { ok: false, message: 'Release amount exceeds currently withheld retention.' };
  }

  const nextReleased = item.retention_released_cents + releaseCents;
  const { error } = await supabase
    .from('open_items')
    .update({ retention_released_cents: nextReleased })
    .eq('id', item.id);

  if (error) return { ok: false, message: `Could not release retention: ${error.message}` };

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'retention_release',
    entity_table: 'open_items',
    entity_id: item.id,
    before_data: { retention_released_cents: item.retention_released_cents },
    after_data: { retention_released_cents: nextReleased, delta_cents: releaseCents },
  });

  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    message: 'Retention released into currently collectible balance (cash unchanged until received).',
  };
}

export async function saveTransactionDraftAction(
  title: string,
  payload: Record<string, string>,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/transactions',
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data, error } = await supabase
    .from('transaction_drafts')
    .insert({
      created_by: session.userId,
      title: title.trim().slice(0, 160) || 'Saved entry draft',
      payload,
    })
    .select('id')
    .single();

  if (error) {
    return { ok: false, message: 'Could not save draft.' };
  }

  revalidatePath('/cashflow/transactions');
  return { ok: true, createdId: data.id, message: 'Saved as draft (excluded from cash balances and forecast).' };
}

export async function deleteTransactionDraftAction(draftId: string): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin', 'encoder'],
    nextPath: '/cashflow/transactions',
  });
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  await supabase
    .from('transaction_drafts')
    .delete()
    .eq('id', draftId)
    .eq('created_by', session.userId);

  revalidatePath('/cashflow/transactions');
  return { ok: true, message: 'Draft deleted.' };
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
    dedicated_project_id: String(formData.get('dedicated_project_id') ?? ''),
    custodian: String(formData.get('custodian') ?? ''),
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

  const payload: Record<string, unknown> = {
    name: parsed.data.name,
    account_type: parsed.data.account_type,
    account_last4: parsed.data.account_last4,
    opening_balance_cents: openingCents,
    opening_date: parsed.data.opening_date,
    dedicated_project_id: parsed.data.dedicated_project_id,
    custodian: parsed.data.custodian,
    created_by: session.userId,
  };

  let { data: inserted, error } = await supabase
    .from('accounts')
    .insert(payload)
    .select('id, name, account_type, opening_balance_cents')
    .single();

  if (error && /column .* does not exist/i.test(error.message)) {
    delete payload.dedicated_project_id;
    delete payload.custodian;
    const retry = await supabase
      .from('accounts')
      .insert(payload)
      .select('id, name, account_type, opening_balance_cents')
      .single();
    inserted = retry.data;
    error = retry.error;
  }

  if (error || !inserted) {
    return { ok: false, message: `Could not add account: ${error?.message ?? 'Unknown error'}` };
  }

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'account_change',
    entity_table: 'accounts',
    entity_id: inserted.id,
    after_data: inserted,
  });

  revalidatePath('/cashflow', 'layout');
  return { ok: true, createdId: inserted.id, message: `Account "${parsed.data.name}" created.` };
}

export async function toggleArchiveAccountAction(id: string, archive: boolean): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/accounts',
  });

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  // Server-side archive guard (A11): block archiving funded or pending accounts
  if (archive) {
    const [accRes, txnRes] = await Promise.all([
      supabase
        .from('accounts')
        .select('id, name, account_type, account_last4, opening_balance_cents, opening_date, is_archived, created_at')
        .eq('id', id)
        .maybeSingle<AccountRow>(),
      supabase
        .from('transactions')
        .select('id, txn_date, due_date, txn_type, status, amount_cents, account_id, counterpart_account_id, project_id, category_id, payment_method, reference_no, counterparty, description, receipt_path, void_reason, created_by, voided_by, voided_at, created_at')
        .or(`account_id.eq.${id},counterpart_account_id.eq.${id}`),
    ]);

    if (accRes.data) {
      const [bal] = computeAccountBalances(
        [accRes.data],
        (txnRes.data ?? []) as TransactionRow[],
      );
      const guard = checkAccountArchivable(bal);
      if (!guard.allowed) {
        return { ok: false, message: guard.reason ?? 'Account cannot be archived right now.' };
      }
    }
  }

  const { error } = await supabase
    .from('accounts')
    .update({ is_archived: archive })
    .eq('id', id);

  if (error) return { ok: false, message: error.message || 'Could not update account status.' };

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

export async function createProjectWithAccountsAction(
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

  const { data: project, error } = await supabase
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

  if (error || !project) {
    return { ok: false, message: `Could not create project: ${error?.message ?? 'Unknown error'}` };
  }

  const linkedIds = formData
    .getAll('linked_account_ids')
    .map(String)
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const defaultCollectionId = String(formData.get('default_collection_account_id') ?? '');
  let defaultExpenseId = String(formData.get('default_expense_account_id') ?? '');

  // Dedicated site wallet handling (Admin creates ₱0 wallet; Encoder submits Wallet Setup Request — A12)
  const wantWallet = formData.get('create_site_wallet') === 'true';
  const walletName = String(formData.get('wallet_name') ?? '').trim();
  const walletCustodian = String(formData.get('wallet_custodian') ?? '').trim();
  const fundFromId = String(formData.get('fund_from_account_id') ?? '').trim();
  const proposedTransferRaw = String(formData.get('proposed_transfer_amount') ?? '0').trim();
  const proposedTransferCents = parsePhpToCents(proposedTransferRaw || '0', true, false) ?? 0;

  let noteSuffix = '';

  if (wantWallet && walletName.length >= 2) {
    if (session.profile.role === 'admin') {
      const { data: wallet } = await supabase
        .from('accounts')
        .insert({
          name: walletName,
          account_type: 'cash',
          opening_balance_cents: 0,
          opening_date: getManilaTodayIso(),
          dedicated_project_id: project.id,
          custodian: walletCustodian,
          created_by: session.userId,
        })
        .select('id')
        .single();

      if (wallet) {
        linkedIds.push(wallet.id);
        if (!defaultExpenseId || defaultExpenseId === '__NEW_WALLET__') {
          defaultExpenseId = wallet.id;
        }
        // Prepare a PENDING transfer (never auto-cleared until cash handover is confirmed!)
        if (proposedTransferCents > 0 && /^[0-9a-f-]{36}$/i.test(fundFromId)) {
          await supabase.from('transactions').insert({
            txn_date: getManilaTodayIso(),
            due_date: getManilaTodayIso(),
            txn_type: 'transfer',
            status: 'pending',
            amount_cents: proposedTransferCents,
            account_id: fundFromId,
            counterpart_account_id: wallet.id,
            payment_method: 'cash',
            description: `Initial site cash handover to ${walletName}`,
            created_by: session.userId,
          });
          noteSuffix = ' Site wallet created at ₱0.00 with a pending funding transfer ready to confirm.';
        } else {
          noteSuffix = ' Site wallet created at ₱0.00.';
        }
      }
    } else {
      // Encoder submits a wallet request — creates ZERO funds or ledger movement (A12)
      await supabase.from('wallet_requests').insert({
        project_id: project.id,
        requested_by: session.userId,
        wallet_name: walletName,
        custodian: walletCustodian,
        fund_from_account_id: /^[0-9a-f-]{36}$/i.test(fundFromId) ? fundFromId : null,
        proposed_transfer_cents: proposedTransferCents,
        status: 'pending',
      });
      noteSuffix = ' Dedicated site wallet request submitted for admin approval.';
    }
  }

  // Save project <-> account links
  const uniqueLinked = Array.from(new Set(linkedIds));
  if (uniqueLinked.length > 0) {
    await supabase.from('project_accounts').insert(
      uniqueLinked.map((accId) => ({
        project_id: project.id,
        account_id: accId,
        is_default_collection: accId === defaultCollectionId,
        is_default_expense: accId === defaultExpenseId,
        created_by: session.userId,
      })),
    );
  }

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'project_change',
    entity_table: 'cf_projects',
    entity_id: project.id,
    after_data: project,
  });

  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    projectId: project.id,
    createdId: project.id,
    message: `Project "${project.name}" created.${noteSuffix}`,
  };
}

export async function decideWalletRequestAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/accounts',
  });

  const requestId = String(formData.get('request_id') ?? '');
  const decision = String(formData.get('decision') ?? '');
  const note = String(formData.get('decision_note') ?? '').trim().slice(0, 300);

  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !['approved', 'rejected'].includes(decision)) {
    return { ok: false, message: 'Invalid wallet request decision.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: req } = await supabase
    .from('wallet_requests')
    .select('*')
    .eq('id', requestId)
    .eq('status', 'pending')
    .maybeSingle();

  if (!req) return { ok: false, message: 'Wallet request not found or already processed.' };

  let createdAccountId: string | null = null;

  if (decision === 'approved') {
    const { data: wallet, error: accErr } = await supabase
      .from('accounts')
      .insert({
        name: req.wallet_name,
        account_type: 'cash',
        opening_balance_cents: 0,
        opening_date: getManilaTodayIso(),
        dedicated_project_id: req.project_id,
        custodian: req.custodian,
        created_by: session.userId,
      })
      .select('id')
      .single();

    if (accErr || !wallet) {
      return { ok: false, message: `Could not create wallet: ${accErr?.message ?? 'Unknown error'}` };
    }
    createdAccountId = wallet.id;

    await supabase.from('project_accounts').upsert(
      {
        project_id: req.project_id,
        account_id: wallet.id,
        is_default_collection: false,
        is_default_expense: true,
        created_by: session.userId,
      },
      { onConflict: 'project_id,account_id' },
    );

    if (req.proposed_transfer_cents > 0 && req.fund_from_account_id) {
      await supabase.from('transactions').insert({
        txn_date: getManilaTodayIso(),
        due_date: getManilaTodayIso(),
        txn_type: 'transfer',
        status: 'pending',
        amount_cents: req.proposed_transfer_cents,
        account_id: req.fund_from_account_id,
        counterpart_account_id: wallet.id,
        payment_method: 'cash',
        description: `Approved initial site cash transfer to ${req.wallet_name}`,
        created_by: session.userId,
      });
    }
  }

  await supabase
    .from('wallet_requests')
    .update({
      status: decision,
      decision_by: session.userId,
      decision_note: note,
      decision_at: new Date().toISOString(),
      created_account_id: createdAccountId,
    })
    .eq('id', requestId);

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'wallet_request',
    entity_table: 'wallet_requests',
    entity_id: requestId,
    after_data: { status: decision, created_account_id: createdAccountId, note },
  });

  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    message:
      decision === 'approved'
        ? `Approved "${req.wallet_name}" at ₱0.00.`
        : `Rejected wallet request "${req.wallet_name}".`,
  };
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

export async function toggleArchiveProjectAction(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const session = await requireCashflowSession({
    roles: ['admin'],
    nextPath: '/cashflow/projects',
  });

  const parsed = archiveProjectSchema.safeParse({
    id: String(formData.get('id') ?? ''),
    archive: formData.get('archive') === 'true',
    archive_reason: String(formData.get('archive_reason') ?? ''),
  });

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Invalid project request.' };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { ok: false, message: 'Database unavailable.' };

  const { data: project, error: projErr } = await supabase
    .from('cf_projects')
    .select(
      'id, code, name, portfolio_slug, client_name, location, project_type, status, contract_amount_cents, budget_cents, retention_pct, start_date, target_end_date',
    )
    .eq('id', parsed.data.id)
    .maybeSingle<ProjectRow>();

  if (projErr || !project) {
    return { ok: false, message: 'Project not found.' };
  }

  if (parsed.data.archive) {
    const [accRes, txnRes] = await Promise.all([
      supabase
        .from('accounts')
        .select(
          'id, name, account_type, account_last4, opening_balance_cents, opening_date, is_archived, dedicated_project_id, custodian, created_at',
        )
        .eq('dedicated_project_id', project.id),
      supabase
        .from('transactions')
        .select(
          'id, txn_date, due_date, expected_date, cleared_date, txn_type, status, amount_cents, account_id, counterpart_account_id, project_id, category_id, payment_method, reference_no, counterparty, description, receipt_path, void_reason, created_by, voided_by, voided_at, created_at',
        ),
    ]);

    const [position] = computeProjectPositions([project], (txnRes.data ?? []) as TransactionRow[], {
      accounts: (accRes.data ?? []) as AccountRow[],
    });

    const guard = checkProjectArchivable(position);
    if (!guard.allowed) {
      return { ok: false, message: guard.reason ?? 'Project cannot be removed right now.' };
    }
  }

  const updatePayload = parsed.data.archive
    ? {
        is_archived: true,
        archived_at: new Date().toISOString(),
        archived_by: session.userId,
        archive_reason: parsed.data.archive_reason || 'Removed from active view',
      }
    : {
        is_archived: false,
        archived_at: null,
        archived_by: null,
        archive_reason: null,
      };

  const { error } = await supabase
    .from('cf_projects')
    .update(updatePayload)
    .eq('id', project.id);

  if (error) {
    if (/column .*is_archived.* does not exist/i.test(error.message)) {
      return {
        ok: false,
        message: 'Run supabase/migrations/003_project_soft_delete.sql in Supabase SQL Editor first.',
      };
    }
    return { ok: false, message: error.message || 'Could not update project visibility.' };
  }

  await supabase.from('audit_logs').insert({
    actor_id: session.userId,
    action: 'project_change',
    entity_table: 'cf_projects',
    entity_id: project.id,
    before_data: { code: project.code, name: project.name, is_archived: !parsed.data.archive },
    after_data: updatePayload,
  });

  revalidatePath('/cashflow', 'layout');
  return {
    ok: true,
    projectId: project.id,
    message: parsed.data.archive
      ? `"${project.name}" removed from active views (preserved in database and recoverable anytime).`
      : `"${project.name}" restored to active views.`,
  };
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

  if (
    parsed.data.user_id === session.userId &&
    (!parsed.data.is_active || parsed.data.role !== 'admin')
  ) {
    return {
      ok: false,
      message: 'You cannot demote or deactivate your own active admin account.',
    };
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
