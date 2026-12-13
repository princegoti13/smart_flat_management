import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LandingPage, LoginPage, NotFoundPage } from '../pages/public/PublicPages';
import { AuthProvider } from '../context/AuthContext';
import '../translations/i18n';

describe('Smart Flat Management Frontend Components', () => {
  it('renders public landing page with all three module descriptions', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Unified Digital Management/i)).toBeInTheDocument();
    expect(screen.getByText(/Main President Module/i)).toBeInTheDocument();
    expect(screen.getByText(/Wing President Module/i)).toBeInTheDocument();
    expect(screen.getByText(/Flat Member Module/i)).toBeInTheDocument();
  });

  it('renders login page form controls', () => {
    render(
      <AuthProvider>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthProvider>
    );
    expect(screen.getByRole('heading', { name: /Sign In/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('name@society.com')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Sign In/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('renders 404 page with home link', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );
    expect(screen.getByText('404')).toBeInTheDocument();
    expect(screen.getByText(/Return Home/i)).toBeInTheDocument();
  });
});
