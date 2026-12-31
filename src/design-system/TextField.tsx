import { useId, type InputHTMLAttributes } from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function TextField({ label, hint, error, className = '', ...props }: Props) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? hint;
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        className="min-h-10 rounded-md border border-control bg-surface px-3 aria-invalid:border-danger"
        {...props}
      />
      {message && (
        <p id={messageId} className={`text-sm ${error ? 'text-danger' : 'text-graphite'}`}>
          {message}
        </p>
      )}
    </div>
  );
}
