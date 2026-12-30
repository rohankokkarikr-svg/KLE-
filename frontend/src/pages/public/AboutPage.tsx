import { VerificationBadge } from '../../components/common/VerificationBadge';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-extrabold text-slate-900">About CampusGenie</h1>
      <p className="mt-3 text-base leading-relaxed text-slate-600">
        CampusGenie is an institution-first AI campus assistant designed for{' '}
        <strong>KLE Society&apos;s College of BCA, Gokak</strong> (affiliated with Rani Channamma
        University, Belagavi). Unlike generic chatbots, CampusGenie prioritizes verified college
        records and clearly distinguishes official rules from unverified or conflicting reports.
      </p>

      <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Information Verification Standards</h2>
        <p className="mt-1 text-sm text-slate-600">
          Every institutional record displayed in CampusGenie carries a live verification status:
        </p>

        <div className="mt-5 space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <VerificationBadge status="VERIFIED_OFFICIAL" />
            <span className="text-slate-600">
              Confirmed from official college documents, website notices, or authorized admins.
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <VerificationBadge status="USER_REPORTED" />
            <span className="text-slate-600">
              Collected from student/user reports and pending formal notice confirmation.
            </span>
          </div>
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <VerificationBadge status="PENDING_VERIFICATION" />
            <span className="text-slate-600">
              Awaiting review by an authorized college administrator.
            </span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <VerificationBadge status="CONFLICTING" />
            <span className="text-slate-600">
              Different sources disagree; CampusGenie highlights both until verified.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
