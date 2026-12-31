import { Type, type FunctionDeclaration } from '@google/genai';

export const CAMPUS_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_upcoming_events',
    description:
      'Retrieve upcoming published college events at KLE Society\'s College of BCA, Gokak from the live database. Use whenever a student asks what events are happening soon, this week, this month, or upcoming.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days_ahead: {
          type: Type.INTEGER,
          description: 'Number of days ahead from today to search (1 to 180). Default 30.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Maximum number of events to return (1 to 20). Default 10.',
        },
      },
    },
  },
  {
    name: 'search_events',
    description:
      'Search published college events by keyword (title, description, venue, or organizer).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Search keyword, e.g. "hackathon", "coding", "Inception", "workshop".',
        },
        include_past: {
          type: Type.BOOLEAN,
          description: 'Whether to include past events in addition to upcoming ones. Default false.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_event_details',
    description:
      'Get full details (venue, dates, registration deadline, registration URL, eligibility, organizer) for a specific published event by ID or title.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        event_id: {
          type: Type.STRING,
          description: 'Optional UUID of the event.',
        },
        title_query: {
          type: Type.STRING,
          description: 'Partial or full title of the event.',
        },
      },
    },
  },
  {
    name: 'get_events_by_category',
    description: 'Filter published college events by category.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          format: 'enum',
          enum: [
            'technical',
            'coding',
            'hackathon',
            'workshop',
            'seminar',
            'sports',
            'nss',
            'academic',
            'other',
          ],
          description: 'Event category to filter by.',
        },
        upcoming_only: {
          type: Type.BOOLEAN,
          description: 'If true, only return events starting on or after today. Default true.',
        },
      },
      required: ['category'],
    },
  },
  {
    name: 'get_academic_calendar',
    description:
      'Retrieve published academic calendar entries and published IA/practical/semester examination schedules from Supabase.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        semester_number: {
          type: Type.INTEGER,
          description: 'Optional BCA semester number (1 to 6).',
        },
        event_type: {
          type: Type.STRING,
          description:
            'Optional calendar type: term_start, ia_exam, practical_exam, semester_exam, holiday, submission, general.',
        },
        upcoming_only: {
          type: Type.BOOLEAN,
          description: 'Whether to restrict dated entries to upcoming dates. Default false.',
        },
      },
    },
  },
  {
    name: 'search_college_notices',
    description:
      'Search published college announcements and official circulars by keyword or category.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Optional keyword to filter notices by title or content.',
        },
        category: {
          type: Type.STRING,
          description:
            'Optional notice category: general, academic, exam, holiday, placement, scholarship, urgent.',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Maximum number of notices to return (1 to 15). Default 6.',
        },
      },
    },
  },
  {
    name: 'search_facilities_information',
    description:
      'Retrieve stored information about campus facilities (labs, library, girls hostel, Gokak bus transport, sports, parking, Wi-Fi conflict, canteen, student support) along with their verification status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: {
          type: Type.STRING,
          description: 'Topic keyword, e.g. "hostel", "bus", "library", "lab", "wifi", "cricket", "canteen".',
        },
        facility_type: {
          type: Type.STRING,
          format: 'enum',
          enum: [
            'all',
            'hostel',
            'transport',
            'library',
            'lab',
            'sports',
            'wifi',
            'canteen',
            'parking',
            'support',
          ],
          description: 'Optional category filter. Default "all".',
        },
      },
      required: ['topic'],
    },
  },
  {
    name: 'search_faculty_information',
    description:
      'Retrieve verified faculty members, lecturers, class teachers, designations, qualifications, and semester teaching details from Supabase (and klebcagokak.com if needed). Always call this when a student asks about any teacher/madam/sir, class teacher, HOD, or who teaches a semester.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Faculty name, title, or role keyword, e.g. "Aishwarya", "class teacher", "4th sem", "Principal", "all".',
        },
        semester_number: {
          type: Type.INTEGER,
          description: 'Optional BCA semester number (1 to 6).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'fetch_official_website_info',
    description:
      'Retrieve live official college information directly from KLE BCA Gokak official website (https://klebcagokak.com/), including events, seminars/workshops, Inception fests, placements, faculty, admissions, achievements, toppers, AICTE info, grievance portal, and contact details. Use whenever upcoming events or institutional details are not found in internal database records.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            'Search query for official website pages, e.g. "upcoming events", "placements 2024-25", "faculty", "admissions", "seminar workshop", "grievance".',
        },
        topic: {
          type: Type.STRING,
          format: 'enum',
          enum: [
            'all',
            'events',
            'notices',
            'academics',
            'faculty',
            'placements',
            'admissions',
            'about',
            'grievance',
          ],
          description: 'Optional website section filter. Default "all".',
        },
      },
      required: ['query'],
    },
  },
];
