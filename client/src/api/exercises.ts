import { apiClient } from './client';
import type { ExerciseCatalogEntry } from '@/types';

export const exercisesApi = {
  catalog: () =>
    apiClient.get<{ data: ExerciseCatalogEntry[] }>('/exercises/catalog').then((r) => r.data.data),

  // Demo GIF/still image for one exercise. Every route needs the Bearer
  // token (only the apiClient instance attaches it), so a plain <img src>
  // won't work here — fetch the blob ourselves and hand back an object URL.
  // Not every exercise has media: a 404 resolves to null rather than
  // throwing, so callers can render nothing instead of a broken image.
  fetchMedia: (name: string, kind: 'image' | 'gif'): Promise<string | null> =>
    apiClient
      .get(`/exercises/${encodeURIComponent(name)}/media/${kind}`, { responseType: 'blob' })
      .then((r) => URL.createObjectURL(r.data as Blob))
      .catch((err) => {
        if (err.response?.status === 404) return null;
        throw err;
      }),
};
