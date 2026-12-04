import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DashboardDto, ProfileDto, SessionUser } from '@shared/api';
import { api } from './api';
import { resetAppearanceOnLogout } from './appearance';

export const keys = {
  session: ['session'] as const,
  profile: ['profile'] as const,
  dashboard: ['dashboard'] as const,
  contests: ['contests'] as const,
};

export function useSession() {
  return useQuery({
    queryKey: keys.session,
    queryFn: () => api<{ user: SessionUser | null }>('/api/auth/session'),
    staleTime: 60_000,
    retry: 1,
  });
}

export function useProfile(enabled = true) {
  return useQuery({ queryKey: keys.profile, queryFn: () => api<ProfileDto>('/api/profile'), enabled });
}

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => api<DashboardDto>('/api/dashboard') });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' }),
    onSettled: () => {
      qc.clear();
      qc.setQueryData(keys.session, { user: null });
      resetAppearanceOnLogout();
    },
  });
}
