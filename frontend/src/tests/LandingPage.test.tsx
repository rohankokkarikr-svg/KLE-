import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { AuthContextValue } from '../context/AuthContext';
import { LandingPage } from '../pages/public/LandingPage';

const mockUseAuth = vi.fn<() => Partial<AuthContextValue>>();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('LandingPage hero section', () => {
  it('renders the template headline, pill CTAs, and KLE BCA Gokak campus photo', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: false,
      role: null,
      isSupabaseReady: true,
    });

    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Learn Smarter,/i)).toBeInTheDocument();
    expect(screen.getByText(/Achieve More\./i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore Program' })).toHaveAttribute(
      'href',
      '#program'
    );
    expect(screen.getByRole('link', { name: 'CampusGenie AI' })).toHaveAttribute(
      'href',
      '/student/chat'
    );
    expect(
      screen.getByAltText("KLE Society's College of BCA, Gokak Campus")
    ).toBeInTheDocument();
  });
});
