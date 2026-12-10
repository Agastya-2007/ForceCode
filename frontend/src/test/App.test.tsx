import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from '../App';

describe('ForceCode Phase 1 UI Shell', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = 'dark';
  });

  it('opens directly into Problems view with clearly labelled sample data', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Sample Data Preview:/i)).toBeInTheDocument();
    expect(screen.getByText('Cardboard for Pictures')).toBeInTheDocument();
    expect(screen.getByText('Watermelon')).toBeInTheDocument();
  });

  it('toggles dark and light mode and persists preference', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const themeBtn = screen.getByRole('button', { name: /switch to light mode/i });
    fireEvent.click(themeBtn);

    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(window.localStorage.getItem('forcecode_theme')).toBe('light');
  });

  it('filters problems, toggles spoiler-free tags, and toggles bookmarks', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    const searchInput = screen.getByRole('searchbox', { name: /search problems/i });
    fireEvent.change(searchInput, { target: { value: 'Watermelon' } });

    expect(screen.getByText('Watermelon')).toBeInTheDocument();
    expect(screen.queryByText('Scuza')).not.toBeInTheDocument();

    const bookmarkBtn = screen.getByRole('button', { name: /bookmark watermelon/i });
    expect(bookmarkBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(bookmarkBtn);
    expect(bookmarkBtn).toHaveAttribute('aria-pressed', 'true');

    const hideTagsBtn = screen.getByRole('button', { name: /hide tags/i });
    fireEvent.click(hideTagsBtn);
    expect(screen.getByText(/Tags hidden \(spoiler-free\)/i)).toBeInTheDocument();
  });

  it('navigates across Dashboard, Study Plans, and Workspace without simulated execution', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
    expect(screen.getByText(/Rating History \(Sample\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /^Study Plans$/i }));
    expect(screen.getByText(/Curated Study Plans & DSA Sheets/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /^Workspace$/i }));
    expect(screen.getByRole('region', { name: /Problem statement pane/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run \(Phase 7\)/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Submit \(Phase 9\)/i })).toBeDisabled();

    const langSelect = screen.getByRole('combobox', { name: /programming language/i });
    fireEvent.change(langSelect, { target: { value: 'python3' } });
    expect((screen.getByRole('textbox', { name: /code editor/i }) as HTMLTextAreaElement).value).toContain(
      'def solve()',
    );
  });
});
