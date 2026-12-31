import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/design-system/Button';
import { TextField } from '@/design-system/TextField';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { createProject, DEFAULT_CEILING_M } from '@/shared/models/factory';
import { applyTemplate, templates } from '@/floorplan/templates';
import { useNotify } from '@/shared/notifications/context';
import { addProject } from '@/storage/project-repository';
import { newProjectForm } from './new-project-form';

type Errors = Partial<Record<'name' | 'floorCount' | 'ceilingHeight', string>>;

export function NewProject() {
  useDocumentTitle('New project');
  const navigate = useNavigate();
  const notify = useNotify();
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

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
    setErrors({});
    setSaving(true);
    try {
      const blank = createProject(parsed.data);
      // A starter plan furnishes the ground floor; other floors start empty.
      const template = templates.find((t) => t.id === parsed.data.template);
      const project = template
        ? {
            ...blank,
            floors: blank.floors.map((f, i) => (i === 0 ? applyTemplate(f, template) : f)),
          }
        : blank;
      await addProject(project);
      notify(`Created “${project.name}”.`, 'success');
      await navigate(`/app/editor/${project.id}`);
    } catch (error) {
      reportError(error, 'Create project');
      notify(toAppError(error).message, 'error');
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 py-8">
      <h1 className="text-2xl">New project</h1>
      <p className="mt-2 text-ink-muted">
        Have a floor plan already?{' '}
        <Link to="/app/import" className="font-semibold text-primary-text underline">
          Import a drawing
        </Link>
      </p>
      <form noValidate onSubmit={submit} className="mt-6 flex flex-col gap-5">
        <TextField label="Project name" name="name" autoComplete="off" error={errors.name} />
        <TextField
          label="Number of floors"
          name="floorCount"
          type="number"
          min={1}
          max={10}
          defaultValue={1}
          error={errors.floorCount}
        />
        <TextField
          label="Ceiling height (m)"
          name="ceilingHeight"
          type="number"
          step={0.05}
          defaultValue={DEFAULT_CEILING_M}
          hint="Applies to every floor."
          error={errors.ceilingHeight}
        />
        <fieldset>
          <legend className="mb-2 font-semibold">Start from</legend>
          <div className="space-y-2">
            {[
              { id: '', name: 'Blank plan', summary: 'Draw everything yourself.' },
              ...templates,
            ].map((option) => (
              <label
                key={option.id}
                className="flex cursor-pointer items-start gap-3 rounded-menu border border-hairline-strong p-3 has-checked:bg-primary-soft"
              >
                <input
                  type="radio"
                  name="template"
                  value={option.id}
                  defaultChecked={option.id === ''}
                  aria-describedby={`template-${option.id || 'blank'}`}
                  aria-label={option.name}
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block font-semibold text-ink-strong">{option.name}</span>
                  <span id={`template-${option.id || 'blank'}`} className="text-ink-muted">
                    {option.summary}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" disabled={saving}>
          {saving ? 'Creating…' : 'Create project'}
        </Button>
      </form>
    </div>
  );
}
