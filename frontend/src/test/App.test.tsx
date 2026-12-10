import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from '../App';

describe('ForceCode Phase 1.5 Obsidian Ember UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.className = 'dark';
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  it('renders the Obsidian Ember hero, computational field, and clearly labelled sample data', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Think deeper\./i)).toBeInTheDocument();
    expect(screen.getByText(/Code stronger\./i)).toBeInTheDocument();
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

  it('filters problems with search, custom dropdown keyboard nav, topic pills, hide tags, and bookmarks', () => {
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

    // Empty state reset
    fireEvent.change(searchInput, { target: { value: 'nonexistent-xyz' } });
    expect(screen.getByText(/No matching problems/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reset filters/i }));
    expect(screen.getByText('Scuza')).toBeInTheDocument();

    // Keyboard navigation in custom Rating dropdown
    const ratingBtn = screen.getByRole('button', { name: /filter by rating/i });
    fireEvent.keyDown(ratingBtn, { key: 'ArrowDown' });
    fireEvent.keyDown(ratingBtn, { key: 'ArrowDown' });
    fireEvent.keyDown(ratingBtn, { key: 'ArrowDown' });
    fireEvent.keyDown(ratingBtn, { key: 'ArrowDown' });
    fireEvent.keyDown(ratingBtn, { key: 'Enter' });
    expect(screen.getByText('Greetings')).toBeInTheDocument();
    expect(screen.queryByText('Watermelon')).not.toBeInTheDocument();

    // Topic pill filter
    fireEvent.click(screen.getByRole('button', { name: /^dp$/i }));
    expect(screen.getByText(/No matching problems/i)).toBeInTheDocument();
  });

  it('navigates across Dashboard (with heatmap tooltip), Study Plans, and Workspace', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
    expect(screen.getByText(/Performance Dashboard/i)).toBeInTheDocument();
    expect(screen.getByText(/Rating History \(Sample\)/i)).toBeInTheDocument();

    const heatmapCells = screen.getAllByRole('button', { name: /submissions$/i });
    expect(heatmapCells.length).toBeGreaterThan(0);
    fireEvent.focus(heatmapCells[0]);
    expect(screen.getByText(/sample submissions/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /^Study Plans$/i }));
    expect(screen.getByText(/Curated Study Plans & DSA Sheets/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /^Workspace$/i }));
    expect(screen.getByRole('region', { name: /Problem statement pane/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Run \(Phase 7\)/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Submit \(Phase 9\)/i })).toBeDisabled();

    // Switch language via custom accessible Dropdown
    const langBtn = screen.getByRole('button', { name: /programming language/i });
    fireEvent.click(langBtn);
    fireEvent.click(screen.getByRole('option', { name: 'Python 3' }));
    expect(screen.getByRole('textbox', { name: /^code editor$/i }).textContent).toContain(
      'def solve()',
    );

    // Load sample into custom input and check Expected Output tab
    fireEvent.click(screen.getByRole('button', { name: /Use in Custom/i }));
    expect(screen.getByRole('textbox', { name: /Custom test input/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Expected Output/i }));
    expect(screen.getByText(/Execution pending Phase 7/i)).toBeInTheDocument();
  });
});
