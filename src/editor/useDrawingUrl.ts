import { useEffect, useState } from 'react';
import { reportError } from '@/shared/errors/report-error';
import { getAsset } from '@/storage/project-repository';

/** An object URL for a saved drawing, released when no longer shown. */
export function useDrawingUrl(assetId: string | undefined): string | undefined {
  const [loaded, setLoaded] = useState<{ id: string; url: string }>();
  useEffect(() => {
    if (!assetId) return;
    let url: string | undefined;
    let current = true;
    getAsset(assetId).then(
      (blob) => {
        if (!blob || !current) return;
        url = URL.createObjectURL(blob);
        setLoaded({ id: assetId, url });
      },
      (error: unknown) => reportError(error, 'Load drawing'),
    );
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [assetId]);
  return loaded && loaded.id === assetId ? loaded.url : undefined;
}
