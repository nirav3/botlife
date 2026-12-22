import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Play, Pause } from 'lucide-react';
import { exercisesApi } from '@/api/exercises';

interface ExerciseMediaProps {
  exerciseName: string;
  className?: string;
  /**
   * 'thumb' — small square icon (list rows, tight spaces).
   * 'banner' — full-width hero strip at the top of a workout exercise card.
   * Source images are only 180×180 (the upstream dataset's fixed
   * resolution), so the banner centers the square frame at a modest,
   * still-sharp size inside a full-width band rather than stretching it
   * edge-to-edge and blurring it out.
   */
  variant?: 'thumb' | 'banner';
}

/**
 * Demo GIF for an exercise (tap to freeze on the still frame). Media is
 * matched server-side against the imported hasaneyldrm/exercises-dataset
 * (see src/services/exerciseMedia.service.ts) — coverage isn't exhaustive
 * (custom/AI-generated exercise names may not match anything in the
 * dataset), so this renders nothing rather than a broken image when
 * there's no match, same as an exercise ExerciseCatalog doesn't know.
 *
 * Media © Gym visual (gymvisual.com), used under the dataset's terms —
 * kept visible via the tooltip.
 */
export function ExerciseMedia({ exerciseName, className, variant = 'thumb' }: ExerciseMediaProps) {
  const [playing, setPlaying] = useState(true);

  const { data: gifUrl } = useQuery({
    queryKey: ['exercise-media', exerciseName, 'gif'],
    queryFn: () => exercisesApi.fetchMedia(exerciseName, 'gif'),
    staleTime: Infinity,
    retry: false,
  });
  // Only bother fetching the still frame once we know this exercise has media at all.
  const { data: imageUrl } = useQuery({
    queryKey: ['exercise-media', exerciseName, 'image'],
    queryFn: () => exercisesApi.fetchMedia(exerciseName, 'image'),
    staleTime: Infinity,
    retry: false,
    enabled: gifUrl != null,
  });

  if (!gifUrl) return null;

  const src = playing || !imageUrl ? gifUrl : imageUrl;
  const label = `${playing ? 'Tap to pause' : 'Tap to play'} · media © gymvisual.com`;

  if (variant === 'banner') {
    return (
      <button
        type="button"
        onClick={() => setPlaying((p) => !p)}
        title={label}
        className={`relative block w-full h-52 sm:h-64 bg-surface-2 rounded-t-2xl overflow-hidden ${className ?? ''}`}
      >
        <img src={src} alt={exerciseName} className="h-full w-auto max-w-full mx-auto object-contain" />
        <span className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/50 text-white text-xs rounded-full px-2 py-1">
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {playing ? 'Pause' : 'Play'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`relative shrink-0 w-16 h-16 rounded-lg overflow-hidden border border-line bg-surface-2 ${className ?? ''}`}
      onClick={() => setPlaying((p) => !p)}
      title={label}
    >
      <img src={src} alt={exerciseName} className="w-full h-full object-cover" />
      <span className="absolute bottom-0.5 right-0.5 bg-black/50 text-white rounded-full p-0.5">
        {playing ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
      </span>
    </button>
  );
}
