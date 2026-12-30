import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusEventsPage } from '../pages/student/CampusEventsPage';
import { ChatPage } from '../pages/student/ChatPage';
import { CollegeFacilitiesPage } from '../pages/student/CollegeFacilitiesPage';

const mockApiRequest = vi.fn();
const mockStreamSseRequest = vi.fn();

vi.mock('../services/apiClient', () => ({
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
  streamSseRequest: (...args: unknown[]) => mockStreamSseRequest(...args),
}));

describe('Checkpoint 5 Student Screens & Tool Calling UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('loads and displays live events, announcements, and event details modal', async () => {
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path.startsWith('/events')) {
        return {
          events: [
            {
              id: 'ev-1',
              title: 'KLE BCA Coding Contest 2026',
              slug: 'kle-bca-coding-contest',
              category: 'coding',
              description: 'Annual inter-division programming competition for BCA students.',
              venue: 'BCA Computer Lab 1',
              start_date: '2027-01-15T10:00:00Z',
              end_date: null,
              registration_deadline: '2027-01-12T17:00:00Z',
              registration_url: 'https://klebcagokak.com/',
              organizer: 'BCA Department',
              eligibility: 'All BCA Students',
              verification_status: 'VERIFIED_OFFICIAL',
              source_reference: 'Admin Event Portal',
            },
          ],
        };
      }
      if (path.startsWith('/announcements')) {
        return {
          announcements: [
            {
              id: 'ann-1',
              title: 'IA-1 Schedule Released',
              content: 'Ensure 75% subject-wise attendance before IA-1.',
              category: 'exam',
              priority: 'important',
              attachment_url: null,
              published_at: '2026-12-28T09:00:00Z',
              verification_status: 'VERIFIED_OFFICIAL',
              source_reference: 'Principal Office',
            },
          ],
        };
      }
      return {};
    });

    render(
      <MemoryRouter>
        <CampusEventsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('KLE BCA Coding Contest 2026')).toBeInTheDocument();
    });
    expect(screen.getByText('IA-1 Schedule Released')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View Details' }));
    expect(
      screen.getAllByText('Annual inter-division programming competition for BCA students.')
    ).toHaveLength(2);
    expect(screen.getByText('Open Registration Link')).toBeInTheDocument();
  });

  it('renders live DB tool call badge in ChatPage when SSE emits tool_call event', async () => {
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === '/chat/conversations') {
        return { conversations: [] };
      }
      if (path.startsWith('/chat/conversations/conv-1')) {
        return {
          conversation: { id: 'conv-1', title: 'Events Query' },
          messages: [
            {
              id: 'm-1',
              role: 'user',
              content: 'What events are happening?',
              citations: [],
              suggested_prompts: [],
              created_at: '2026-12-29T10:00:00Z',
            },
            {
              id: 'm-2',
              role: 'assistant',
              content: 'Here is the upcoming KLE BCA Hackathon.',
              citations: [],
              tool_calls: [{ name: 'get_upcoming_events', ok: true, resultCount: 1 }],
              suggested_prompts: [],
              created_at: '2026-12-29T10:00:05Z',
            },
          ],
        };
      }
      return {};
    });

    mockStreamSseRequest.mockImplementation(
      async (
        _path: string,
        _body: unknown,
        onEvent: (event: string, payload: unknown) => void
      ) => {
        onEvent('session', { conversationId: 'conv-1' });
        onEvent('tool_call', {
          name: 'get_upcoming_events',
          args: { days_ahead: 30 },
          ok: true,
          resultCount: 1,
        });
        onEvent('token', { text: 'Here is the upcoming KLE BCA Hackathon.' });
        onEvent('done', {});
      }
    );

    render(
      <MemoryRouter initialEntries={['/student/chat']}>
        <Routes>
          <Route path="/student/chat" element={<ChatPage />} />
          <Route path="/student/chat/:id" element={<ChatPage />} />
        </Routes>
      </MemoryRouter>
    );

    const textarea = await screen.findByPlaceholderText(/Ask about attendance/i);
    fireEvent.change(textarea, { target: { value: 'What events are happening?' } });
    fireEvent.submit(textarea.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/Live DB: get_upcoming_events \(1 found\)/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Here is the upcoming KLE BCA Hackathon\./)).toBeInTheDocument();
  });

  it('displays verification badges for Conflicting Wi-Fi and User-Reported Hostel info', async () => {
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === '/college') {
        return {
          collegeProfile: {
            id: 'col-1',
            college_name: "KLE Society's College of BCA, Gokak",
            short_name: 'KLE BCA Gokak',
            address: 'Near Byalikata, Gokak, Karnataka',
            website_url: 'https://klebcagokak.com/',
            university_name: 'Rani Channamma University, Belagavi',
            principal_name: 'Prof. Prashant M. Kivati',
            principal_qualification: null,
            contact_emails: [],
            contact_phones: [],
            working_hours: {
              days: 'Monday - Saturday',
              regular_timings: '9:30 AM - 1:30 PM',
              daily_break: '11:30 AM - 11:45 AM',
              weekly_holiday: 'Sunday',
            },
            office_hours: {
              days: 'Monday - Saturday',
              timings: '9:30 AM - 5:30 PM',
            },
            verification_status: 'VERIFIED_OFFICIAL',
            source_reference: 'https://klebcagokak.com/',
          },
        };
      }
      if (path === '/college/facilities') {
        return {
          facilities: [
            {
              id: 'fac-wifi',
              name: 'Campus Wi-Fi',
              facility_type: 'wifi',
              title: 'Campus Wi-Fi Availability',
              content: 'Website mentions Wi-Fi; student report states no free campus-wide Wi-Fi.',
              timings: null,
              location: 'Campus',
              rules: null,
              availability_status: 'conflicting',
              verification_status: 'CONFLICTING',
              source_reference: 'Conflict Audit',
            },
          ],
          hostelInformation: [
            {
              id: 'hos-1',
              hostel_name: 'KLE BCA Girls Hostel',
              eligibility: 'Girls (BCA only)',
              boys_hostel_available: false,
              estimated_capacity: '50-100 students',
              annual_fee_inr: 5000,
              included_amenities: ['Accommodation', 'Food', 'Wi-Fi'],
              curfew_timings: 'Leave 9:00 AM, return by 6:00 PM',
              leave_policy: 'Written application with warden and parent permission',
              visitor_policy: 'With warden permission',
              required_documents: ['Aadhaar card'],
              warden_name: null,
              warden_contact: null,
              meal_timings: null,
              content: 'Girls hostel inside campus',
              verification_status: 'USER_REPORTED',
              source_reference: 'Student Report',
            },
          ],
          transportRoutes: [],
          sportsFacilities: [],
        };
      }
      if (path === '/college/rules') {
        return { attendancePolicies: [], collegeRules: [] };
      }
      if (path === '/college/academic-information') {
        return { faculty: [] };
      }
      return {};
    });

    render(
      <MemoryRouter>
        <CollegeFacilitiesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Campus Wi-Fi')).toBeInTheDocument();
    });
    expect(
      screen.getByText('9:30 AM - 1:30 PM (Monday - Saturday) · Break: 11:30 AM - 11:45 AM')
    ).toBeInTheDocument();
    expect(screen.getByText('9:30 AM - 5:30 PM (Monday - Saturday)')).toBeInTheDocument();
    expect(screen.getByText('Conflicting Sources')).toBeInTheDocument();
    expect(screen.getByText('KLE BCA Girls Hostel')).toBeInTheDocument();
    expect(screen.getByText('User Reported')).toBeInTheDocument();
  });
});
