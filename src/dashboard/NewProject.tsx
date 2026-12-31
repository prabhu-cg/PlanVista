import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/design-system/Button';
import { TextField } from '@/design-system/TextField';
import { toAppError } from '@/shared/errors/app-error';
import { reportError } from '@/shared/errors/report-error';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { createProject, DEFAULT_CEILING_MM } from '@/shared/models/factory';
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
      const project = createProject(parsed.data);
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
          label="Ceiling height (mm)"
          name="ceilingHeight"
          type="number"
          step={50}
          defaultValue={DEFAULT_CEILING_MM}
          hint="Applies to every floor."
          error={errors.ceilingHeight}
        />
        <Button type="submit" disabled={saving}>
          {saving ? 'Creating…' : 'Create project'}
        </Button>
      </form>
    </div>
  );
}
