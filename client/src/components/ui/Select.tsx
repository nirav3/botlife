import { ReactNode, SelectHTMLAttributes, forwardRef, useId } from 'react';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  children: ReactNode;
}

// Mirrors Input.tsx's API/id-wiring — same htmlFor/aria-describedby pattern,
// pulled out as its own component since several pages were each hand-rolling
// an identical (and disconnected — no htmlFor) <label> + <select> pair.
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, className = '', id, children, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const errorId = `${selectId}-error`;

    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={selectId} className="text-sm font-medium text-ink">{label}</label>
        )}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={`border rounded-lg px-3 py-2 text-sm bg-surface text-ink outline-none transition-colors
            ${error ? 'border-danger focus:ring-danger/30' : 'border-line focus:border-accent-violet focus:ring-accent-violet/30'}
            focus:ring-2 ${className}`}
          {...props}
        >
          {children}
        </select>
        {error && <p id={errorId} role="alert" className="text-xs text-danger">{error}</p>}
      </div>
    );
  }
);
Select.displayName = 'Select';
