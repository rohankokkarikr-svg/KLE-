import type { VerificationStatus } from '../../types';

const BADGE_STYLES: Record<VerificationStatus, { label: string; classes: string }> = {
  VERIFIED_OFFICIAL: {
    label: 'Verified Official',
    classes: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  },
  USER_REPORTED: {
    label: 'User Reported',
    classes: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  },
  PENDING_VERIFICATION: {
    label: 'Pending Verification',
    classes: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  },
  CONFLICTING: {
    label: 'Conflicting Sources',
    classes: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  },
  OUTDATED: {
    label: 'Outdated',
    classes: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  },
  ARCHIVED: {
    label: 'Archived',
    classes: 'bg-slate-100 text-slate-500 ring-slate-400/20',
  },
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const style = BADGE_STYLES[status] ?? BADGE_STYLES.PENDING_VERIFICATION;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style.classes}`}
    >
      {style.label}
    </span>
  );
}
