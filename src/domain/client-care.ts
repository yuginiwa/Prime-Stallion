// ============================================================================
// PRIME STALLION WARRANTY, AFTER-SALES & CLIENT PORTAL DOMAIN ENGINE
// Pure, deterministic rules enforcing Acceptance Tests W01–W18 & C01–C16.
// Zero pre-loaded production sample records.
// ============================================================================

export type PortalRole = 'owner' | 'co_owner' | 'authorized_rep' | 'occupant';
export type MembershipStatus = 'invited' | 'active' | 'suspended' | 'revoked' | 'transferred';
export type CasePriority = 'urgent' | 'high' | 'routine' | 'inquiry';
export type DangerFlag = 'possible_danger' | 'no_danger' | 'unclear';
export type IntakeChannel = 'client_portal' | 'phone' | 'walk_in' | 'email';
export type CaseStatus =
  | 'received'
  | 'being_reviewed'
  | 'visit_proposed'
  | 'visit_confirmed'
  | 'waiting_approval'
  | 'work_in_progress'
  | 'please_confirm'
  | 'closed'
  | 'closed_unconfirmed'
  | 'reopened';
export type CoverageOutcome =
  | 'under_review'
  | 'covered_ps'
  | 'manufacturer_referral'
  | 'mixed_scope'
  | 'paid_service_offered'
  | 'goodwill'
  | 'disputed';
export type IssueStatus =
  | 'open'
  | 'in_progress'
  | 'awaiting_parts'
  | 'pending_client'
  | 'resolved'
  | 'cancelled';
export type VisitType = 'inspection' | 'repair' | 'mixed';
export type AppointmentStatus =
  | 'proposed'
  | 'confirmed'
  | 'rescheduled'
  | 'completed'
  | 'no_access'
  | 'cancelled';
export type ReleaseKind =
  | 'progress_update'
  | 'drawing'
  | 'turnover_doc'
  | 'service_report'
  | 'statement';
export type ReleaseStatus = 'prepared' | 'approved' | 'released' | 'superseded' | 'withdrawn';
export type DecisionType = 'selection' | 'optional_addition' | 'drawing_ack' | 'change_request';
export type DecisionStatus = 'open' | 'approved' | 'declined' | 'conflict_review' | 'superseded';
export type ProofStatus = 'pending_review' | 'matched' | 'partial_match' | 'unmatched' | 'reversed';

export type CpMembershipRow = {
  id: string;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  unit_label: string;
  user_id: string | null;
  email: string;
  full_name: string;
  portal_role: PortalRole;
  can_view_billing: boolean;
  can_decide: boolean;
  invitation_token: string | null;
  invitation_expires_at: string | null;
  status: MembershipStatus;
  revoked_at: string | null;
  session_invalidated_at: string | null;
  ownership_verified_note: string;
  created_at: string;
};

export type AsHandoverPackRow = {
  id: string;
  pack_ref: string;
  activation_key: string | null;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  unit_label: string;
  walkthrough_date: string | null;
  handover_date: string | null;
  client_contact_name: string;
  project_rep_name: string;
  signed_handover_ref: string;
  checklist_json: Array<{
    record: string;
    version_or_id: string;
    status: string;
    follow_up: string;
  }>;
  open_punch_json: Array<{
    item_id: string;
    location: string;
    work: string;
    owner: string;
    deadline: string;
  }>;
  exceptions_note: string;
  next_contact_name: string;
  status: 'draft' | 'in_progress' | 'completed';
  created_at: string;
};

export type AsWarrantyComponentRow = {
  id: string;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  unit_label: string;
  room_area: string;
  component_code: string;
  description_model: string;
  installer_supplier: string;
  source_doc_ref: string;
  source_version: string;
  clause_page: string;
  issuer: string;
  trigger_event: string;
  trigger_evidence: string;
  verified_start_date: string | null;
  verified_end_date: string | null;
  covered_scope: string;
  exceptions_conditions: string;
  entitled_party: string;
  transfer_review_required: boolean;
  history_json: Array<{
    date: string;
    ref: string;
    change: string;
    reviewed_by: string;
  }>;
  reviewed_by_name: string;
  next_review_note: string;
  created_at: string;
};

export type AsCaseRow = {
  id: string;
  case_ref: string;
  submission_key: string | null;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  unit_label: string;
  room_area: string;
  component_id: string | null;
  category: string;
  title: string;
  description: string;
  first_noticed_date: string | null;
  recurrence_of_case_id: string | null;
  linked_punch_ref: string;
  linked_punch_due_date: string | null;
  intake_channel: IntakeChannel;
  reporter_name: string;
  reporter_relationship: string;
  preferred_contact: string;
  access_authorized_person: string;
  restricted_access_notes: string;
  danger_flag: DangerFlag;
  is_urgent: boolean;
  urgent_escalation_ref: string;
  urgent_acknowledged_at: string | null;
  urgent_acknowledged_by: string | null;
  priority: CasePriority;
  routing_path: string;
  coordinator_name: string;
  assigned_trade: string;
  first_human_response_at: string | null;
  next_client_update_due: string | null;
  status: CaseStatus;
  client_resolution_status: 'pending' | 'resolved' | 'still_an_issue' | 'unconfirmed_admin_close';
  admin_close_reason: string;
  admin_close_contact_attempts: number;
  revision_no: number;
  received_at: string;
  created_by: string | null;
  created_at: string;
};

export type AsCaseIssueRow = {
  id: string;
  case_id: string;
  line_no: number;
  title: string;
  component_ref: string;
  coverage_outcome: CoverageOutcome;
  coverage_basis: string;
  supporting_doc_ref: string;
  payer: 'prime_stallion' | 'manufacturer' | 'client' | 'mixed' | 'tbd';
  client_charge_cents: number;
  optional_paid_title: string;
  optional_paid_cents: number;
  optional_paid_status: 'none' | 'proposed' | 'approved' | 'declined';
  vendor_ref: string;
  first_reviewer_id: string | null;
  dispute_reviewer_id: string | null;
  dispute_reason: string;
  issue_status: IssueStatus;
  next_owner_name: string;
  next_due_date: string | null;
};

export type AsWorkOrderRow = {
  id: string;
  wo_ref: string;
  case_id: string;
  project_code: string;
  project_name: string;
  unit_label: string;
  visit_type: VisitType;
  assigned_tech_id: string | null;
  assigned_tech_name: string;
  trade: string;
  slot_date: string;
  slot_window: string;
  appointment_status: AppointmentStatus;
  reschedule_reason: string;
  authorized_scope: string;
  approval_ref: string;
  findings: string;
  checks_completed: string;
  remaining_work: string;
  parts_refs: string[];
  time_refs: string[];
  client_visible_notes: string;
  visit_acknowledged_at: string | null;
  visit_acknowledged_by: string;
  access_active: boolean;
  created_at: string;
};

export type CpReleaseRow = {
  id: string;
  release_ref: string;
  cf_project_id: string | null;
  project_code: string;
  project_name: string;
  unit_label: string;
  release_kind: ReleaseKind;
  title: string;
  version_no: number;
  cutoff_date: string;
  verified_pct: number | null;
  planned_pct: number | null;
  agreed_finish_date: string | null;
  forecast_finish_date: string | null;
  next_update_date: string | null;
  client_summary: string;
  next_steps: string;
  approved_files_json: Array<{ label: string; ref: string }>;
  status: ReleaseStatus;
  superseded_by_id: string | null;
  notification_status: 'pending' | 'sent' | 'failed';
  viewed_at: string | null;
  acknowledged_at: string | null;
  released_at: string | null;
  created_at: string;
};

export type CpDecisionRow = {
  id: string;
  decision_ref: string;
  project_code: string;
  project_name: string;
  unit_label: string;
  decision_type: DecisionType;
  title: string;
  affected_area: string;
  question_text: string;
  options_json: string[];
  price_impact_cents: number | null;
  schedule_impact_text: string;
  in_signed_scope: boolean;
  due_date: string | null;
  required_quorum: number;
  version_no: number;
  status: DecisionStatus;
  created_at: string;
};

export type CpDecisionResponseRow = {
  id: string;
  decision_id: string;
  version_no: number;
  responder_user_id: string | null;
  responder_name: string;
  response_action: 'choose' | 'ask_question' | 'request_change' | 'decline';
  selected_option: string;
  comment_text: string;
  created_at: string;
};

export type CpPaymentProofRow = {
  id: string;
  proof_ref: string;
  submission_key: string | null;
  project_code: string;
  project_name: string;
  unit_label: string;
  billing_ref: string;
  gross_billing_cents: number;
  retention_held_cents: number;
  prior_cleared_cents: number;
  claimed_amount_cents: number;
  payment_date: string;
  payment_method: string;
  bank_reference: string;
  file_name: string;
  storage_key: string;
  status: ProofStatus;
  matched_amount_cents: number;
  finance_note: string;
  created_at: string;
};

export type CpMessageRow = {
  id: string;
  project_code: string;
  unit_label: string;
  case_id: string | null;
  visibility: 'client_visible' | 'internal_only';
  sender_name: string;
  body: string;
  created_at: string;
};

export type AsEvidenceRow = {
  id: string;
  evidence_ref: string;
  case_id: string | null;
  work_order_id: string | null;
  project_code: string;
  unit_label: string;
  room_code: string;
  category: 'before' | 'during' | 'after' | 'damage' | 'document' | 'receipt';
  caption: string;
  original_filename: string;
  client_approved_derivative: boolean;
  created_at: string;
};

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  received: 'Received',
  being_reviewed: 'Being reviewed',
  visit_proposed: 'Visit proposed',
  visit_confirmed: 'Visit confirmed',
  waiting_approval: 'Waiting for approval',
  work_in_progress: 'Work in progress',
  please_confirm: 'Please confirm',
  closed: 'Closed',
  closed_unconfirmed: 'Closed without client confirmation',
  reopened: 'Reopened',
};

export const COVERAGE_OUTCOME_LABELS: Record<CoverageOutcome, string> = {
  under_review: 'Under review',
  covered_ps: 'Covered by Prime Stallion',
  manufacturer_referral: 'Manufacturer / subcontractor referral',
  mixed_scope: 'Mixed scope (covered + optional paid)',
  paid_service_offered: 'Paid service offered',
  goodwill: 'Goodwill assistance',
  disputed: 'Disputed — second review',
};

export const PRIORITY_LABELS: Record<CasePriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  routine: 'Routine',
  inquiry: 'Inquiry',
};

export const PORTAL_ROLE_LABELS: Record<PortalRole, string> = {
  owner: 'Owner',
  co_owner: 'Co-owner',
  authorized_rep: 'Authorized representative',
  occupant: 'Occupant',
};

export const PROOF_STATUS_LABELS: Record<ProofStatus, string> = {
  pending_review: 'Pending Finance check',
  matched: 'Confirmed & matched',
  partial_match: 'Partially matched',
  unmatched: 'Unmatched — clarification needed',
  reversed: 'Reversed / returned cheque',
};

// ============================================================================
// W01: IDEMPOTENT HANDOVER ACTIVATION & COMPONENT REGISTER CREATION
// ============================================================================
export function activateHandoverIdempotently(params: {
  existingActivationKeys: string[];
  existingComponentKeys: string[];
  activationKey: string;
  projectCode: string;
  unitLabel: string;
  components: Array<{ componentCode: string; sourceVersion: string }>;
}) {
  const alreadyActivated = params.existingActivationKeys.includes(params.activationKey);
  const compSet = new Set(params.existingComponentKeys);
  const newlyCreatedKeys: string[] = [];

  for (const c of params.components) {
    const key = `${params.projectCode.toUpperCase()}::${params.unitLabel.toUpperCase()}::${c.componentCode.toUpperCase()}::${c.sourceVersion.toLowerCase()}`;
    if (!compSet.has(key)) {
      compSet.add(key);
      newlyCreatedKeys.push(key);
    }
  }

  return {
    propertyLinksCount: 1,
    reusedActivation: alreadyActivated,
    totalRegisterEntries: compSet.size,
    newlyCreatedKeys,
  };
}

// ============================================================================
// W02, W03, W04, W05: SERVICE INTAKE, URGENCY, PUNCH LINKING & IDEMPOTENCY
// ============================================================================
export function evaluateServiceIntake(params: {
  existingCasesBySubmissionKey: Record<string, { caseRef: string; evidenceIds: string[] }>;
  submissionKey: string;
  hasWarrantyDocOnFile: boolean;
  dangerFlag: DangerFlag;
  attachedEvidenceIds: string[];
  existingPunchItem?: { punchRef: string; originalDueDate: string } | null;
}) {
  // W05: Repeated submission after network timeout returns original case & merges all distinct evidence
  const existing = params.existingCasesBySubmissionKey[params.submissionKey];
  if (existing) {
    const mergedEvidence = Array.from(
      new Set([...existing.evidenceIds, ...params.attachedEvidenceIds]),
    );
    return {
      accepted: true,
      reusedCaseRef: existing.caseRef,
      evidenceIds: mergedEvidence,
      urgentEscalated: params.dangerFlag === 'possible_danger',
      showImmediateEmergencyOptions: params.dangerFlag === 'possible_danger',
      openedRecordsReview: !params.hasWarrantyDocOnFile,
      linkedPunchRef: params.existingPunchItem?.punchRef ?? null,
      preservedPunchDueDate: params.existingPunchItem?.originalDueDate ?? null,
    };
  }

  // W03: Possible immediate danger ALWAYS escalates immediately regardless of photos/warranty docs
  const isUrgent = params.dangerFlag === 'possible_danger';

  return {
    accepted: true, // W02: Never auto-reject when warranty doc is missing
    reusedCaseRef: null,
    evidenceIds: Array.from(new Set(params.attachedEvidenceIds)),
    urgentEscalated: isUrgent,
    showImmediateEmergencyOptions: isUrgent,
    blockedForMissingPhoto: false,
    openedRecordsReview: !params.hasWarrantyDocOnFile,
    coverageInitialStatus: 'under_review' as CoverageOutcome,
    // W04: Link existing punch item without resetting its original due date
    linkedPunchRef: params.existingPunchItem?.punchRef ?? null,
    preservedPunchDueDate: params.existingPunchItem?.originalDueDate ?? null,
    resetPunchDueDate: false,
  };
}

// ============================================================================
// W06: COVERAGE BOUNDARY & OWNERSHIP TRANSFER REVIEW (NEVER AUTO-REJECT)
// ============================================================================
export function evaluateCoverageBoundaryAndTransfer(params: {
  reportDateIso: string;
  verifiedEndDateIso: string | null;
  ownershipChanged: boolean;
}) {
  const isBoundaryOrExpired =
    params.verifiedEndDateIso !== null && params.reportDateIso >= params.verifiedEndDateIso;
  const requiresHumanReview =
    params.verifiedEndDateIso === null || isBoundaryOrExpired || params.ownershipChanged;

  return {
    autoRejected: false, // W06 hard invariant!
    requiresRecordedReview: requiresHumanReview,
    preservedReportDate: params.reportDateIso,
    flags: [
      ...(params.verifiedEndDateIso === null ? ['unknown_warranty_end_date'] : []),
      ...(isBoundaryOrExpired ? ['boundary_or_post_term_date'] : []),
      ...(params.ownershipChanged ? ['ownership_transfer_review'] : []),
    ],
  };
}

// ============================================================================
// W07: ATOMIC APPOINTMENT SLOT RESERVATION (PREVENT DOUBLE BOOKING)
// ============================================================================
export function reserveVisitSlotAtomically(params: {
  bookedSlots: Array<{ techName: string; dateIso: string; window: string }>;
  requested: { techName: string; dateIso: string; window: string };
  alternativeWindows: string[];
}) {
  const norm = (s: string) => s.trim().toLowerCase();
  const conflict = params.bookedSlots.some(
    (b) =>
      norm(b.techName) === norm(params.requested.techName) &&
      b.dateIso === params.requested.dateIso &&
      norm(b.window) === norm(params.requested.window),
  );
  if (conflict) {
    const offeredAlternatives = params.alternativeWindows.filter(
      (win) =>
        !params.bookedSlots.some(
          (b) =>
            norm(b.techName) === norm(params.requested.techName) &&
            b.dateIso === params.requested.dateIso &&
            norm(b.window) === norm(win),
        ),
    );
    return {
      booked: false,
      doubleBooked: false,
      createdDuplicateCase: false,
      offeredAlternatives,
    };
  }
  return {
    booked: true,
    doubleBooked: false,
    createdDuplicateCase: false,
    offeredAlternatives: [] as string[],
  };
}

// ============================================================================
// W08, W09, W10: INSPECTION VS REPAIR, MIXED COVERED/PAID, AND PENDING PARTS
// ============================================================================
export function evaluateVisitScopeAndBilling(params: {
  visitType: VisitType;
  coveredItemTitle: string;
  optionalPaidItem?: { title: string; amountCents: number; clientAuthorized: boolean } | null;
  requiresAdditionalPart: boolean;
}) {
  const paidRepairAuthorized =
    params.visitType !== 'inspection' && Boolean(params.optionalPaidItem?.clientAuthorized);

  const clientBillableCents =
    params.optionalPaidItem && params.optionalPaidItem.clientAuthorized
      ? params.optionalPaidItem.amountCents
      : 0;

  return {
    coveredClientChargeCents: 0, // W09: Covered adjustment stays ₱0 to client!
    optionalClientBillableCents: clientBillableCents,
    paidRepairAuthorized, // W08: Inspection alone never implies paid repair authorization
    caseRemainsOpen: params.requiresAdditionalPart, // W10: Pending part keeps case open
    pendingActionRequired: params.requiresAdditionalPart,
  };
}

// ============================================================================
// W11, W12, W13: TECHNICIAN UNIT LOCK, VENDOR DELAY, COVERAGE DISPUTE
// ============================================================================
export function validateTechnicianUnitAccess(params: {
  assignedUnitKey: string;
  requestedUnitKey: string;
  assignmentActive: boolean;
}) {
  const allowed =
    params.assignmentActive &&
    params.assignedUnitKey.trim().toUpperCase() === params.requestedUnitKey.trim().toUpperCase();
  return {
    allowed,
    auditEvent: allowed ? null : 'technician_unauthorized_unit_access',
  };
}

export function resolveVendorDelayOwnership(params: {
  vendorResponded: boolean;
  internalCoordinatorName: string;
  nextClientUpdateDue: string;
}) {
  return {
    clientUpdateOwner: params.internalCoordinatorName, // W12: Coordinator always owns client update
    nextClientUpdateDue: params.nextClientUpdateDue,
    vendorFollowUpRequired: !params.vendorResponded,
  };
}

export function routeCoverageDispute(params: {
  firstReviewerId: string;
  proposedSecondReviewerId: string;
  priorOutcome: CoverageOutcome;
}) {
  if (params.firstReviewerId === params.proposedSecondReviewerId) {
    return {
      accepted: false,
      priorDecisionPreserved: true,
      reason: 'Disputed coverage must be assigned to a different authorized reviewer (W13).',
    };
  }
  return {
    accepted: true,
    priorDecisionPreserved: true,
    priorOutcome: params.priorOutcome,
    assignedSecondReviewerId: params.proposedSecondReviewerId,
  };
}

// ============================================================================
// W14, W15, W16, W17, W18: CLOSURE, RECURRENCE, MULTI-ISSUE & REPLAY GUARDS
// ============================================================================
export function evaluateCaseClosureAndRecurrence(params: {
  issues: Array<{ id: string; status: IssueStatus; nextOwner?: string; nextDueDate?: string }>;
  clientConfirmedResolution: boolean;
  adminClosePolicyApplied?: boolean;
  contactAttemptsCount?: number;
  isRecurrenceAfterClosure?: boolean;
  originalCaseRef?: string;
  financeReconciliationPending?: boolean;
}) {
  // W18: If ANY non-cancelled issue is still open, case cannot be resolved!
  const unresolvedIssues = params.issues.filter(
    (i) => i.status !== 'resolved' && i.status !== 'cancelled',
  );
  if (unresolvedIssues.length > 0) {
    return {
      canCloseCase: false,
      resultingStatus: 'work_in_progress' as CaseStatus,
      countedAsConfirmedResolution: false,
      nextOwner: unresolvedIssues[0].nextOwner ?? 'Service coordinator',
      nextDueDate: unresolvedIssues[0].nextDueDate ?? null,
      linkedRecurrenceOf: null,
      constructionProgressAddedPct: 0,
      financeRecordsAccessible: Boolean(params.financeReconciliationPending),
    };
  }

  // W15: Problem returns after closure -> preserve original history & flag linked recurrence
  if (params.isRecurrenceAfterClosure) {
    return {
      canCloseCase: false,
      resultingStatus: 'reopened' as CaseStatus,
      countedAsConfirmedResolution: false,
      originalHistoryPreserved: true,
      linkedRecurrenceOf: params.originalCaseRef ?? 'ORIGINAL',
      flaggedForRootCause: true,
      constructionProgressAddedPct: 0,
      financeRecordsAccessible: Boolean(params.financeReconciliationPending),
    };
  }

  // W14: Nonresponse NEVER claims client acceptance
  if (!params.clientConfirmedResolution) {
    if (params.adminClosePolicyApplied && (params.contactAttemptsCount ?? 0) > 0) {
      return {
        canCloseCase: true,
        resultingStatus: 'closed_unconfirmed' as CaseStatus,
        label: 'Closed without client confirmation',
        countedAsConfirmedResolution: false,
        constructionProgressAddedPct: 0, // W16
        financeRecordsAccessible: true, // W16
      };
    }
    return {
      canCloseCase: false,
      resultingStatus: 'please_confirm' as CaseStatus,
      countedAsConfirmedResolution: false,
      constructionProgressAddedPct: 0,
      financeRecordsAccessible: true,
    };
  }

  return {
    canCloseCase: true,
    resultingStatus: 'closed' as CaseStatus,
    countedAsConfirmedResolution: true,
    constructionProgressAddedPct: 0, // W16 invariant: closing a service job NEVER increases construction progress!
    financeRecordsAccessible: true,
  };
}

export function deduplicateOfflineEvidenceAndMovements(params: {
  existingFileKeys: string[];
  existingMovementRefs: string[];
  replayedFileKey: string;
  replayedMovementRef: string;
}) {
  const files = Array.from(new Set([...params.existingFileKeys, params.replayedFileKey]));
  const movements = Array.from(
    new Set([...params.existingMovementRefs, params.replayedMovementRef]),
  );
  return {
    fileLinks: files,
    movementRefs: movements,
    duplicateFilePrevented: params.existingFileKeys.includes(params.replayedFileKey),
    duplicateMovementPrevented: params.existingMovementRefs.includes(params.replayedMovementRef),
  };
}

export function computeFirstVisitResolution(
  cases: Array<{
    completedVisitsCount: number;
    observationWindowComplete: boolean;
    hadRecurrenceInWindow: boolean;
    confirmedClientResolution: boolean;
  }>,
) {
  const eligible = cases.filter((c) => c.observationWindowComplete && c.confirmedClientResolution);
  const resolvedFirstVisit = eligible.filter(
    (c) => c.completedVisitsCount === 1 && !c.hadRecurrenceInWindow,
  );
  const ratePct =
    eligible.length > 0 ? Number(((resolvedFirstVisit.length / eligible.length) * 100).toFixed(1)) : null;
  return {
    numerator: resolvedFirstVisit.length,
    denominator: eligible.length,
    ratePct,
  };
}

// ============================================================================
// C01, C02, C11, C14, C16: CLIENT PORTAL ISOLATION, REVOCATION & BILLING GUARD
// ============================================================================
export function evaluateUnitScopedAccess(params: {
  membership: {
    status: MembershipStatus;
    projectCode: string;
    unitLabel: string;
    canViewBilling: boolean;
    ownershipVerified?: boolean;
  };
  targetProjectCode: string;
  targetUnitLabel: string;
  requestingBillingView?: boolean;
  ownershipChanged?: boolean;
  projectClosedInPm?: boolean;
}) {
  // C02: Revoked / suspended access denied & sessions invalidated
  if (params.membership.status !== 'active') {
    return {
      allowed: false,
      sessionsInvalidated: params.membership.status === 'revoked',
      discloseMetadata: false,
      reason: 'Access revoked or inactive (C02).',
    };
  }

  // C14: Ownership change requires independent verification before reissuing authorized records
  if (params.ownershipChanged && !params.membership.ownershipVerified) {
    return {
      allowed: false,
      sessionsInvalidated: true,
      discloseMetadata: false,
      requiresOwnershipVerification: true,
      reason: 'Ownership change requires verification before reissuing authorized records (C14).',
    };
  }

  // C01: Strict project + unit isolation
  const sameUnit =
    params.membership.projectCode.trim().toUpperCase() ===
      params.targetProjectCode.trim().toUpperCase() &&
    params.membership.unitLabel.trim().toUpperCase() ===
      params.targetUnitLabel.trim().toUpperCase();
  if (!sameUnit) {
    return {
      allowed: false,
      sessionsInvalidated: false,
      discloseMetadata: false,
      reason: 'Unauthorized unit scope (C01).',
    };
  }

  // C11: Non-financial viewer gets zero billing amounts, documents, or proof metadata
  if (params.requestingBillingView && !params.membership.canViewBilling) {
    return {
      allowed: false,
      sessionsInvalidated: false,
      discloseMetadata: false,
      reason: 'Billing access is not granted for this account (C11).',
    };
  }

  // C16: Handed-over / closed PM job keeps authorized service & finance accessible
  return {
    allowed: true,
    sessionsInvalidated: false,
    discloseMetadata: true,
    accessibleAfterPmClosure: Boolean(params.projectClosedInPm ?? true),
  };
}

// ============================================================================
// C03, C04, C12: CLIENT RELEASE SNAPSHOT, FREEZING & FAILED EMAIL HANDLING
// ============================================================================
export function assembleClientReleaseSnapshot(params: {
  releaseRef: string;
  approvedSummary: string;
  approvedVerifiedPct: number;
  internalNotes: string[];
  allFiles: Array<{ ref: string; label: string; clientApproved: boolean }>;
  laterInternalPctEdit?: number | null;
  emailDeliverySucceeded: boolean;
}) {
  const permittedFiles = params.allFiles
    .filter((f) => f.clientApproved)
    .map((f) => ({ ref: f.ref, label: f.label }));

  return {
    releaseRef: params.releaseRef,
    clientSummary: params.approvedSummary,
    // C04: Later internal progress edit NEVER silently rewrites the published snapshot!
    publishedVerifiedPct: params.approvedVerifiedPct,
    permittedFiles,
    includesInternalNotes: false, // C03
    visibleInPortal: true, // C12: Always visible in portal even if email fails!
    notificationStatus: params.emailDeliverySucceeded ? ('sent' as const) : ('failed' as const),
    requiresDeliveryRetryFollowUp: !params.emailDeliverySucceeded,
  };
}

// ============================================================================
// C05, C06, C07: VERSIONED CLIENT DECISIONS, CO-OWNER QUORUM & SCOPE GUARD
// ============================================================================
export function evaluateClientDecisionSubmission(params: {
  currentVersion: number;
  submittedVersion: number;
  inSignedScope: boolean;
  requiredQuorum: number;
  responsesOnCurrentVersion: Array<{ responderId: string; action: 'choose' | 'decline'; option: string }>;
}) {
  // C07: Item already included in signed scope cannot be added as a duplicate optional addition
  if (params.inSignedScope) {
    return {
      accepted: false,
      status: 'declined' as DecisionStatus,
      reason: 'Item is already included in the signed project scope (C07).',
      triggersAutoApprovalOrBilling: false,
    };
  }

  // C05: Reject stale / superseded revision response
  if (params.submittedVersion !== params.currentVersion) {
    return {
      accepted: false,
      status: 'superseded' as DecisionStatus,
      latestVersion: params.currentVersion,
      reason: `Version ${params.submittedVersion} is superseded. Review version ${params.currentVersion} and submit a fresh response (C05).`,
      triggersAutoApprovalOrBilling: false,
    };
  }

  // C06: Multi-owner conflict detection
  const uniqueResponders = new Map<string, { action: string; option: string }>();
  for (const r of params.responsesOnCurrentVersion) {
    uniqueResponders.set(r.responderId, { action: r.action, option: r.option });
  }
  const distinctChoices = new Set(
    Array.from(uniqueResponders.values()).map((v) => `${v.action}::${v.option}`),
  );
  if (uniqueResponders.size >= 2 && distinctChoices.size > 1) {
    return {
      accepted: true,
      status: 'conflict_review' as DecisionStatus,
      routedForCoordinatorResolution: true,
      triggersAutoApprovalOrBilling: false, // C06 hard invariant!
    };
  }

  const quorumMet = uniqueResponders.size >= params.requiredQuorum;
  const allDeclined =
    quorumMet && Array.from(uniqueResponders.values()).every((v) => v.action === 'decline');

  return {
    accepted: true,
    status: quorumMet
      ? allDeclined
        ? ('declined' as DecisionStatus)
        : ('approved' as DecisionStatus)
      : ('open' as DecisionStatus),
    quorumReceived: uniqueResponders.size,
    requiredQuorum: params.requiredQuorum,
    triggersAutoApprovalOrBilling: false, // Commercial billing & PO stay in separate approved workflows
  };
}

// ============================================================================
// C08, C09, C10: CLIENT BILLING & PAYMENT PROOF RECONCILIATION
// ============================================================================
export function computeBillingProofState(params: {
  grossBillingCents: number;
  retentionHeldCents: number;
  priorClearedCents: number;
  proofs: Array<{
    submissionKey: string;
    allocationKey?: string;
    claimedAmountCents: number;
    status: ProofStatus;
    matchedAmountCents?: number;
  }>;
}) {
  // C08: Deduplicate by submissionKey so submitting the same ₱40k proof twice creates 1 review item
  const uniqueBySub = new Map<string, (typeof params.proofs)[number]>();
  for (const p of params.proofs) {
    if (!uniqueBySub.has(p.submissionKey)) {
      uniqueBySub.set(p.submissionKey, p);
    }
  }
  const deduped = Array.from(uniqueBySub.values());

  // C09: Deduplicate confirmed allocations by allocationKey so retries apply ONCE
  const appliedAllocationKeys = new Set<string>();
  let confirmedAdditionsCents = 0;
  let pendingReviewCents = 0;
  let hasUnmatchedOrReversed = false;

  for (const p of deduped) {
    if (p.status === 'pending_review') {
      pendingReviewCents += p.claimedAmountCents;
    } else if (p.status === 'matched' || p.status === 'partial_match') {
      const allocKey = p.allocationKey ?? p.submissionKey;
      if (!appliedAllocationKeys.has(allocKey)) {
        appliedAllocationKeys.add(allocKey);
        confirmedAdditionsCents += p.matchedAmountCents ?? p.claimedAmountCents;
      }
    } else if (p.status === 'unmatched' || p.status === 'reversed') {
      hasUnmatchedOrReversed = true;
    }
  }

  const clearedToDateCents = params.priorClearedCents + confirmedAdditionsCents;
  const collectibleGrossCents = Math.max(0, params.grossBillingCents - params.retentionHeldCents);
  const outstandingCents = Math.max(0, collectibleGrossCents - clearedToDateCents);

  return {
    reviewItemsCount: deduped.length,
    clearedToDateCents,
    pendingReviewCents, // Kept separate from outstanding (never double-counted!)
    outstandingCents,
    heldRetentionCents: params.retentionHeldCents,
    privateNextStepRequired: hasUnmatchedOrReversed, // C10
  };
}

// ============================================================================
// C13, C15 & SAFE CONTROLLED DOWNLOAD FILENAMES
// ============================================================================
export function reconcileHandoverPunchWithoutDuplicate(params: {
  existingPunchRefs: string[];
  punchRef: string;
}) {
  const alreadyExists = params.existingPunchRefs.includes(params.punchRef);
  return {
    preservedPunchRef: params.punchRef,
    createdDuplicate: false,
    serviceRouteAvailable: true,
    punchRefs: alreadyExists ? params.existingPunchRefs : [...params.existingPunchRefs, params.punchRef],
  };
}

export function deduplicateOfflineClientMessage(params: {
  existingKeys: string[];
  idempotencyKey: string;
  body: string;
}) {
  const reused = params.existingKeys.includes(params.idempotencyKey);
  return {
    reused,
    createdMessagesCount: reused ? 0 : 1,
    keys: reused ? params.existingKeys : [...params.existingKeys, params.idempotencyKey],
    preservedDraftBody: params.body,
  };
}

export function buildServiceEvidenceFilename(params: {
  projectCode: string;
  caseRef: string;
  roomCode: string;
  category: string;
  seqNo: number;
  ext?: string;
}): string {
  const clean = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '-');
  const seq = String(Math.max(1, params.seqNo)).padStart(2, '0');
  const ext = (params.ext ?? 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg';
  return `${clean(params.projectCode)}_${clean(params.caseRef)}_${clean(params.roomCode)}_${clean(params.category)}_${seq}.${ext}`;
}

export function buildPaymentProofDownloadFilename(params: {
  projectCode: string;
  billingRef: string;
  proofRef: string;
  seqNo: number;
  ext?: string;
}): string {
  const clean = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '-');
  const seq = String(Math.max(1, params.seqNo)).padStart(2, '0');
  const ext = (params.ext ?? 'pdf').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'pdf';
  return `${clean(params.projectCode)}_${clean(params.billingRef)}_${clean(params.proofRef)}_${seq}.${ext}`;
}
