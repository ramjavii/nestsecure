'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import type { CreateUserPayload, User } from '@/types';

export function useUsers(params?: { page?: number; search?: string; role?: string }) {
  return useQuery({
    queryKey: ['users', params],
    queryFn: () => api.getUsers({ page_size: 50, ...params }),
  });
}

function useUserMutation<TVars>(
  fn: (vars: TVars) => Promise<unknown>,
  successTitle: string
) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast({ title: successTitle });
    },
    onError: (error: Error) => {
      toast({
        title: 'Error',
        description: error.message || 'No se pudo completar la acción.',
        variant: 'destructive',
      });
    },
  });
}

export function useCreateUser() {
  return useUserMutation((payload: CreateUserPayload) => api.createUser(payload), 'Usuario creado');
}

export function useUpdateUserRole() {
  return useUserMutation(
    ({ id, role }: { id: string; role: User['role'] }) => api.updateUser(id, { role }),
    'Rol actualizado'
  );
}

export function useSetUserActive() {
  return useUserMutation(
    ({ id, isActive }: { id: string; isActive: boolean }) => api.setUserActive(id, isActive),
    'Estado actualizado'
  );
}

export function useDeleteUser() {
  return useUserMutation((id: string) => api.deleteUser(id), 'Usuario eliminado');
}

/** True when the current user can administer users (admin role or superuser). */
export function isAdmin(user?: Pick<User, 'role' | 'is_superuser'> | null): boolean {
  return !!user && (user.role === 'admin' || !!user.is_superuser);
}
