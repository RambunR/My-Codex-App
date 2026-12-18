import type { HistorySeries, Series } from './config';

export function isHistorySeriesCompleted(item: Partial<HistorySeries>): boolean {
  if (typeof item.series_completed === 'boolean') return item.series_completed;
  const episodeCount = Number(item.episode_count) || 0;
  const episodeNumber = Number(item.episode_number) || 0;
  const duration = Number(item.duration) || 0;
  const seconds = Number(item.seconds) || 0;
  if (episodeCount <= 0) return false;
  if (typeof item.finished_episodes === 'number' && item.finished_episodes >= episodeCount) return true;
  return episodeNumber >= episodeCount && duration > 0 && seconds >= Math.max(1, duration - 3);
}

export function summarizeWatchHistory(history: readonly HistorySeries[]) {
  const finishedIds = new Set<string>();
  const inProgressIds = new Set<string>();
  const inProgressHistory: HistorySeries[] = [];

  for (const item of history) {
    if (!item?.id) continue;
    if (isHistorySeriesCompleted(item)) {
      finishedIds.add(item.id);
    } else {
      inProgressIds.add(item.id);
      inProgressHistory.push(item);
    }
  }

  return { finishedIds, inProgressIds, inProgressHistory };
}

export function preferUnfinishedSeries<T extends Pick<Series, 'id'>>(
  list: readonly T[],
  finishedIds: ReadonlySet<string>,
): T[] {
  if (!finishedIds.size || list.length === 0) return [...list];
  const unfinished = list.filter(series => !finishedIds.has(series.id));
  return unfinished.length > 0 ? unfinished : [...list];
}

export function selectHeroPromotions(
  highlights: readonly Series[],
  all: readonly Series[],
  finishedIds: ReadonlySet<string>,
): { suggestions: Series[]; fallback?: Series } {
  const unfinishedHighlights = finishedIds.size
    ? highlights.filter(series => !finishedIds.has(series.id))
    : [...highlights];

  if (unfinishedHighlights.length > 0) {
    return {
      suggestions: unfinishedHighlights,
      fallback: all.find(series => !finishedIds.has(series.id)) || all[0],
    };
  }

  const unfinishedPlayable = finishedIds.size
    ? all.filter(series => series.episode_count > 0 && !finishedIds.has(series.id))
    : all.filter(series => series.episode_count > 0);

  if (unfinishedPlayable.length > 0) {
    return {
      suggestions: highlights.length > 0 ? unfinishedPlayable.slice(0, 6) : [],
      fallback: unfinishedPlayable[0],
    };
  }

  return {
    suggestions: [...highlights],
    fallback: all[0],
  };
}
