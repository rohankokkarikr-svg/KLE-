import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WeeklyTimetablePage } from '../pages/student/WeeklyTimetablePage';

const mockApiRequest = vi.fn();

vi.mock('../services/apiClient', () => ({
  apiRequest: (...args: unknown[]) => mockApiRequest(...args),
}));

describe('WeeklyTimetablePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders timetable days, tasks, and updates progress when toggling completion', async () => {
    mockApiRequest.mockImplementation(async (path: string, opts?: { method?: string }) => {
      if (path === '/study-planner') {
        return {
          plans: [
            {
              id: 'plan-1',
              plan_title: 'BCA Sem 3 Study Plan',
              course_name: 'BCA',
              semester_number: 3,
              target_exam_date: '2027-01-20',
              duration_days: 7,
              daily_available_hours: 3,
              preferred_study_time: 'evening',
              subjects: ['Java', 'Python'],
            },
          ],
        };
      }
      if (path === '/study-planner/plan-1' && !opts?.method) {
        return {
          plan: {
            id: 'plan-1',
            plan_title: 'BCA Sem 3 Study Plan',
            course_name: 'BCA',
            semester_number: 3,
            target_exam_date: '2027-01-20',
            duration_days: 7,
            daily_available_hours: 3,
            preferred_study_time: 'evening',
            subjects: ['Java', 'Python'],
          },
          tasks: [
            {
              id: 'task-1',
              study_plan_id: 'plan-1',
              day_number: 1,
              day_label: 'Monday',
              task_date: '2026-12-29',
              subject_name: 'Java',
              start_time: '18:00',
              end_time: '19:30',
              topic: 'OOP Concepts',
              activity: 'Learn concepts',
              task_type: 'concept',
              priority: 'High',
              completed: false,
              notes: null,
            },
          ],
          progress: { totalTasks: 1, completedTasks: 0, progressPercent: 0 },
        };
      }
      if (path === '/study-planner/tasks/task-1' && opts?.method === 'PATCH') {
        return {
          task: {
            id: 'task-1',
            study_plan_id: 'plan-1',
            day_number: 1,
            day_label: 'Monday',
            task_date: '2026-12-29',
            subject_name: 'Java',
            start_time: '18:00',
            end_time: '19:30',
            topic: 'OOP Concepts',
            activity: 'Learn concepts',
            task_type: 'concept',
            priority: 'High',
            completed: true,
            notes: null,
          },
        };
      }
      return {};
    });

    render(
      <MemoryRouter initialEntries={['/student/timetable']}>
        <Routes>
          <Route path="/student/timetable" element={<WeeklyTimetablePage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('BCA Sem 3 Study Plan')).toBeInTheDocument();
    expect(screen.getByText(/Java: OOP Concepts/)).toBeInTheDocument();
    expect(screen.getByText('0/1 tasks (0%)')).toBeInTheDocument();

    const toggleBtn = screen.getByLabelText('Mark OOP Concepts complete');
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(screen.getByText('1/1 tasks (100%)')).toBeInTheDocument();
    });
  });
});
