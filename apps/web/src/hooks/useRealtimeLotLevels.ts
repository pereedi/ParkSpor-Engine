import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../lib/api-client';
import { getSupabaseClient } from '../lib/supabase';
import { LotLevelsResponse } from '../types/api';

export function useRealtimeLotLevels(lotId: string | undefined) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['lot-levels', lotId],
    enabled: Boolean(lotId),
    queryFn: () =>
      apiRequest<LotLevelsResponse>(`/lots/${lotId}/levels`, { auth: false }),
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!lotId) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const channel = supabase
      .channel(`lot_levels:${lotId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'lot_levels',
          filter: `lot_id=eq.${lotId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['lot-levels', lotId] });
          void queryClient.invalidateQueries({ queryKey: ['lot-detail', lotId] });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [lotId, queryClient]);

  return query;
}
