/** The new project form, in a panel over the project list. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/design-system/Button';
import { TextField } from '@/design-system/TextField';
import { fromTemplate, MIN_STACKED_FLOORS, templates } from '@/floorplan/templates';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { createProject, DEFAULT_CEILING_M } from '@/shared/models/factory';
import { useNotify } from '@/shared/notifications/context';
import { addProject } from '@/storage/project-repository';
import { newProjectForm } from './new-project-form';

type Errors = Partial<Record<'name' | 'floorCount' | 'ceilingHeight', string>>;

export function NewProjectDrawer({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const notify = useNotify();
  const dialog = useRef<HTMLDialogElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const [chosen, setChosen] = useState('');
  const stacks = Boolean(templates.find((t) => t.id === chosen)?.stacks);

  useEffect(() => {
    const element = dialog.current;
    if (!element || element.open) return;
    // Test environments have no modal dialogs.
    if (element.showModal) element.showModal();
    else element.setAttribute('open', '');
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = newProjectForm.safeParse(
      Object.fromEntries(new FormData(event.currentTarget).entries()),
    );
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], issue.message])),
      );
      return;
    }
    const template = templates.find((t) => t.id === parsed.data.template);
    if (template?.stacks && parsed.data.floorCount < MIN_STACKED_FLOORS) {
      setErrors({ floorCount: `Enter a whole number from ${MIN_STACKED_FLOORS} to 10.` });
      return;
    }
    setErrors({});
    setFailure('');
    setSaving(true);
    try {
      const floorCount = template?.stacks ? parsed.data.floorCount : template?.upper ? 2 : 1;
      const blank = createProject({ ...parsed.data, floorCount });
      const project = template ? fromTemplate(blank, template) : blank;
      await addProject(project);
      void navigator.storage?.persist?.().catch(() => undefined);
      notify(`Created “${project.name}”.`, 'success');
      await navigate(`/app/editor/${project.id}`);
    } catch (error) {
      reportError(error, 'Create project');
      // Shown in the panel: a notification would sit behind it.
      setFailure(toAppError(error).message);
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="new-project-title"
      onClose={onClose}
      className="drawer m-0 ml-auto h-dvh max-h-none w-[28rem] max-w-full overflow-y-auto rounded-l-card border border-hairline-strong bg-card text-sm text-ink backdrop:bg-black/50"
    >
      <form noValidate onSubmit={submit} className="flex min-h-full flex-col">
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 id="new-project-title" className="text-2xl">
            New project
          </h2>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
        <p className="px-5 pt-1 text-ink-muted">
          Have a floor plan already?{' '}
          <Link to="/app/import" className="font-semibold text-primary-text underline">
            Import a drawing
          </Link>
        </p>
        <div className="flex flex-col gap-5 p-5">
          <TextField label="Project name" name="name" autoComplete="off" error={errors.name} />
          <fieldset>
            <legend className="mb-2 font-semibold">Start from</legend>
            <div className="space-y-2">
              {[
                { id: '', name: 'Blank plan', summary: 'Draw everything yourself.' },
                ...templates,
              ].map((option) => (
                <label
                  key={option.id}
                  className="group flex cursor-pointer items-start gap-3 rounded-menu border border-hairline-strong p-3 has-checked:bg-primary-soft"
                >
                  <input
                    type="radio"
                    name="template"
                    value={option.id}
                    checked={chosen === option.id}
                    onChange={() => setChosen(option.id)}
                    aria-describedby={`template-${option.id || 'blank'}`}
                    aria-label={option.name}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block font-semibold text-ink-strong">{option.name}</span>
                    <span
                      id={`template-${option.id || 'blank'}`}
                      className="text-ink-muted group-has-checked:text-ink"
                    >
                      {option.summary}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {stacks && (
            <TextField
              label="Number of floors"
              name="floorCount"
              type="number"
              min={MIN_STACKED_FLOORS}
              max={10}
              defaultValue={MIN_STACKED_FLOORS}
              error={errors.floorCount}
            />
          )}
          <TextField
            label="Ceiling height (m)"
            name="ceilingHeight"
            type="number"
            step={0.05}
            defaultValue={DEFAULT_CEILING_M}
            hint="Applies to every floor."
            error={errors.ceilingHeight}
          />
        </div>
        {/* Stays in reach however far the choices scroll. */}
        <div className="sticky bottom-0 mt-auto space-y-2 border-t border-hairline bg-card px-5 py-3">
          {failure && (
            <p role="alert" className="text-danger">
              {failure}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? 'Creating…' : 'Create project'}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
