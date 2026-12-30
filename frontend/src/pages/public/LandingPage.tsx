import {
  BookCheck,
  Bot,
  Building2,
  Bus,
  CalendarRange,
  Clock,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import campusHeroImage from '../../assets/kle-bca-gokak-campus.jpg';
import { useAuth } from '../../context/AuthContext';

const PROGRAM_CARDS = [
  {
    icon: Bot,
    title: 'CampusGenie AI Assistant',
    description:
      'Instant conversational answers about KLE BCA Gokak attendance, dress code, working hours, labs, and notices.',
  },
  {
    icon: BookCheck,
    title: 'Verified Knowledge & Citations',
    description:
      'Searches uploaded official circulars and RCUB SEP syllabus PDFs with exact page and section references.',
  },
  {
    icon: CalendarRange,
    title: 'AI Study Planner',
    description:
      'Generates structured semester timetables for BCA Semesters 1–6 tailored to exam dates and difficult subjects.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Protected Campus Data',
    description:
      'Private student chats and study plans protected by Supabase Row Level Security and verified admin governance.',
  },
];

export function LandingPage() {
  const { isAuthenticated, role, isSupabaseReady } = useAuth();

  return (
    <div className="bg-[#FDFBF7]">
      {/* Hero Section matching template layout with cream-to-campus fade & deep navy base strip */}
      <section
        data-testid="hero-section"
        className="relative overflow-hidden bg-[#FDFBF7]"
      >
        {/* Right-aligned full-height campus image */}
        <div className="relative h-[260px] w-full sm:h-[340px] lg:absolute lg:inset-y-0 lg:right-0 lg:h-full lg:w-[66%]">
          <img
            src={campusHeroImage}
            alt="KLE Society's College of BCA, Gokak Campus"
            className="h-full w-full object-cover object-center"
          />
          {/* Soft cream horizontal mist fade from left into campus photo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden lg:block"
            style={{
              background:
                'linear-gradient(90deg, #FDFBF7 0%, rgba(253, 251, 247, 0.96) 14%, rgba(253, 251, 247, 0.72) 32%, rgba(253, 251, 247, 0.18) 56%, rgba(253, 251, 247, 0) 78%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#FDFBF7] via-transparent to-transparent lg:hidden"
          />
        </div>

        {/* Left Hero Typography & Pill CTAs */}
        <div className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-6 sm:px-6 lg:flex lg:min-h-[540px] lg:items-center lg:px-8 lg:py-20">
          <div className="max-w-lg">
            {!isSupabaseReady && (
              <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                <strong>Setup Notice:</strong> Configure <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in <code>frontend/.env</code>.
              </div>
            )}

            <h1 className="text-4xl font-extrabold tracking-tight text-slate-950 sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
              Learn Smarter,
              <span className="mt-1 block text-[#F27B13]">Achieve More.</span>
            </h1>

            <p className="mt-5 max-w-md text-base leading-relaxed text-slate-600 sm:text-[17px]">
              Quality BCA Education, Official College Guidance, AI Study Plans, And Verified
              Campus Information For KLE Society&apos;s College Of BCA, Gokak.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="#program"
                className="rounded-full bg-[#083C80] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#062e63]"
              >
                Explore Program
              </a>
              <Link
                to={
                  isAuthenticated
                    ? role === 'admin'
                      ? '/admin/dashboard'
                      : '/student/chat'
                    : '/student/chat'
                }
                className="rounded-full bg-[#F27B13] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#dc6c0a]"
              >
                {isAuthenticated ? 'Ask CampusGenie' : 'CampusGenie AI'}
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Deep Navy Accent Bar matching template */}
        <div className="relative z-10 h-3.5 w-full bg-[#083C80]" />
      </section>

      {/* Program & AI Features Section */}
      <section id="program" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-[#F27B13]">
            RCUB SEP BCA · Semesters 1–6
          </span>
          <h2 className="mt-1.5 text-3xl font-extrabold text-[#083C80]">
            Bachelor of Computer Applications &amp; AI Companion
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Affiliated with Rani Channamma University, Belagavi (RCUB) across 3 BCA divisions,
            combining classroom instruction, practical labs, and AI-assisted learning.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {PROGRAM_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:border-[#F27B13]/40 hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#083C80]/8 text-[#083C80]">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{card.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{card.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Admissions & Fees Summary */}
      <section id="admissions" className="border-y border-slate-200/70 bg-white py-14">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-3 lg:px-8">
          <div className="rounded-2xl bg-[#FDFBF7] p-6 ring-1 ring-slate-200/70">
            <GraduationCap className="h-6 w-6 text-[#F27B13]" />
            <h3 className="mt-3 text-base font-bold text-[#083C80]">BCA Eligibility</h3>
            <p className="mt-1.5 text-sm text-slate-600">
              PUC / 10+2 pass from a recognized board. Three active divisions follow the RCUB State
              Education Policy (SEP) framework.
            </p>
          </div>
          <div className="rounded-2xl bg-[#FDFBF7] p-6 ring-1 ring-slate-200/70">
            <Clock className="h-6 w-6 text-[#F27B13]" />
            <h3 className="mt-3 text-base font-bold text-[#083C80]">College &amp; Office Hours</h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Regular Classes: <strong>9:30 AM – 1:30 PM</strong> (Mon–Sat, 11:30–11:45 AM break).
              College Office: <strong>9:30 AM – 5:30 PM</strong>.
            </p>
          </div>
          <div className="rounded-2xl bg-[#FDFBF7] p-6 ring-1 ring-slate-200/70">
            <ShieldCheck className="h-6 w-6 text-[#F27B13]" />
            <h3 className="mt-3 text-base font-bold text-[#083C80]">Fee &amp; Scholarship Info</h3>
            <p className="mt-1.5 text-sm text-slate-600">
              Reported BCA fee is ₹25,000 (annual vs. total course pending official verification).
              SSP government scholarship guidance is available.
            </p>
          </div>
        </div>
      </section>

      {/* Student Life & Facilities */}
      <section id="student-life" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-extrabold text-[#083C80]">Student Life &amp; Campus Facilities</h2>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <Building2 className="h-5 w-5 text-[#F27B13]" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">Library &amp; Computer Labs</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Library (9:00 AM–5:30 PM reported) with digital library and question papers; books due 1
              month before final exams. Computer labs available after 1:30 PM with faculty permission.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <Bus className="h-5 w-5 text-[#F27B13]" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">Girls&apos; Hostel &amp; Bus</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              On-campus Girls&apos; Hostel (50–100 capacity, 9 AM–6 PM curfew) and free Gokak bus
              service (8:30 AM pickup, 1:45 PM drop) — user-reported pending office verification.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <GraduationCap className="h-5 w-5 text-[#F27B13]" />
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">Sports, Tech Fests &amp; Support</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Cricket ground, Chess, Carrom, Table Tennis, coding workshops, hackathons, NSS, student
              counselling, Grievance Portal, and Anti-Ragging Committee.
            </p>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="bg-[#083C80] py-12 text-white">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h2 className="text-xl font-bold">
              KLE Society&apos;s College of BCA, Gokak
            </h2>
            <p className="mt-1 text-sm text-blue-100">
              Principal: Prof. Prashant M. Kivati (B.E., M.Tech in CSE)
            </p>
            <div className="mt-4 flex flex-wrap gap-5 text-xs text-blue-100">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#F27B13]" />
                Near Byalikata Circle, Gokak – 591307, Karnataka
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-[#F27B13]" />
                08332-228650 · +91 9980536788
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="h-4 w-4 text-[#F27B13]" />
                klebcagokak@gmail.com
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/register"
              className="rounded-full bg-[#F27B13] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#dc6c0a]"
            >
              Student Register
            </Link>
            <Link
              to="/login"
              className="rounded-full border border-white/30 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
            >
              Log In
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
