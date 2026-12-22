import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Select } from '@/components/ui/Select';

describe('Select', () => {
  it('positive: the label resolves to the select via htmlFor/id', () => {
    render(
      <Select label="Difficulty">
        <option value="beginner">Beginner</option>
        <option value="advanced">Advanced</option>
      </Select>
    );
    expect(screen.getByLabelText('Difficulty')).toBeInstanceOf(HTMLSelectElement);
  });

  it('positive: an error message is exposed via aria-invalid/aria-describedby', () => {
    render(
      <Select label="Goal" error="Pick a goal">
        <option value="strength">Strength</option>
      </Select>
    );
    const select = screen.getByLabelText('Goal');
    expect(select).toHaveAttribute('aria-invalid', 'true');
    const errorId = select.getAttribute('aria-describedby');
    expect(errorId).toBeTruthy();
    expect(screen.getByText('Pick a goal')).toHaveAttribute('id', errorId);
  });
});
