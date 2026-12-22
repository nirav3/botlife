import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from '@/components/ui/Modal';

function renderModal(onClose = vi.fn()) {
  render(
    <Modal open onClose={onClose} title="Settings">
      <button>First</button>
      <button>Second</button>
    </Modal>
  );
  return onClose;
}

describe('Modal', () => {
  it('positive: renders the title and children when open', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByText('First')).toBeInTheDocument();
  });

  it('negative: renders nothing when closed', () => {
    render(
      <Modal open={false} onClose={vi.fn()} title="Settings">
        <button>First</button>
      </Modal>
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('positive: Escape calls onClose', async () => {
    const onClose = renderModal();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('positive: the close button calls onClose', async () => {
    const onClose = renderModal();
    await userEvent.click(screen.getByRole('button', { name: 'Close modal' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('positive: Tab cycles focus within the dialog instead of escaping it', async () => {
    renderModal();
    const closeButton = screen.getByRole('button', { name: 'Close modal' });
    const second = screen.getByText('Second');

    // Focus starts on the first focusable element inside the dialog (the close button).
    expect(document.activeElement).toBe(closeButton);

    second.focus();
    await userEvent.tab();
    // Wrapping forward from the last item lands back on the first.
    expect(document.activeElement).toBe(closeButton);

    await userEvent.tab({ shift: true });
    // Wrapping backward from the first item lands back on the last.
    expect(document.activeElement).toBe(second);
  });
});
