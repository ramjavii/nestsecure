'use client';

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';
import { Loader2, Plus, ShieldAlert, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageHeader } from '@/components/shared/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { useAuth } from '@/hooks/use-auth';
import {
  isAdmin,
  useCreateUser,
  useDeleteUser,
  useSetUserActive,
  useUpdateUserRole,
  useUsers,
} from '@/hooks/use-users';
import type { User, UserRole } from '@/types';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  operator: 'Operador',
  analyst: 'Analista',
  viewer: 'Lector',
};

const ROLES = Object.keys(ROLE_LABELS) as UserRole[];

function CreateUserDialog({
  open,
  onOpenChange,
  organizationId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
}) {
  const createUser = useCreateUser();
  const [form, setForm] = useState({ email: '', full_name: '', password: '', role: 'viewer' as UserRole });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createUser.mutateAsync({ ...form, organization_id: organizationId });
      setForm({ email: '', full_name: '', password: '', role: 'viewer' });
      onOpenChange(false);
    } catch {
      // Toast shown by the hook
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Nuevo usuario</DialogTitle>
            <DialogDescription>
              La contraseña debe tener al menos 8 caracteres, con mayúsculas, minúsculas y números.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="new-user-name">Nombre completo</Label>
            <Input
              id="new-user-name"
              required
              minLength={2}
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-user-email">Correo electrónico</Label>
            <Input
              id="new-user-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="new-user-password">Contraseña</Label>
            <Input
              id="new-user-password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label>Rol</Label>
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as UserRole })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((role) => (
                  <SelectItem key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createUser.isPending}>
              {createUser.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Crear usuario
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const canManage = isAdmin(currentUser);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [toDelete, setToDelete] = useState<User | null>(null);

  const { data, isLoading } = useUsers(canManage ? { search: search || undefined } : undefined);
  const updateRole = useUpdateUserRole();
  const setActive = useSetUserActive();
  const deleteUser = useDeleteUser();

  if (!canManage) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Usuarios" />
        <EmptyState
          icon={ShieldAlert}
          title="Acceso restringido"
          description="Solo los administradores pueden gestionar usuarios."
        />
      </div>
    );
  }

  const users = data?.items ?? [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Usuarios"
        description="Gestiona quién tiene acceso a tu organización y con qué rol"
        actions={
          <Button onClick={() => setShowCreate(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Nuevo usuario
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <div>
            <CardTitle>Miembros</CardTitle>
            <CardDescription>{data?.total ?? 0} usuarios</CardDescription>
          </div>
          <Input
            placeholder="Buscar por nombre o correo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="max-w-xs"
          />
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : users.length === 0 ? (
            <EmptyState icon={Users} title="Sin usuarios" description="No hay usuarios que coincidan." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Activo</TableHead>
                  <TableHead>Último acceso</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <TableRow key={u.id} data-testid="user-row">
                      <TableCell>
                        <div className="font-medium">
                          {u.full_name}
                          {isSelf && (
                            <Badge variant="outline" className="ml-2 text-xs">
                              Tú
                            </Badge>
                          )}
                        </div>
                        <div className="text-sm text-muted-foreground">{u.email}</div>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={u.role}
                          disabled={isSelf || updateRole.isPending}
                          onValueChange={(role) => updateRole.mutate({ id: u.id, role: role as UserRole })}
                        >
                          <SelectTrigger className="w-40" aria-label={`Rol de ${u.full_name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ROLES.map((role) => (
                              <SelectItem key={role} value={role}>
                                {ROLE_LABELS[role]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={u.is_active}
                          disabled={isSelf || setActive.isPending}
                          aria-label={`Activar ${u.full_name}`}
                          onCheckedChange={(checked) => setActive.mutate({ id: u.id, isActive: checked })}
                        />
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {u.last_login_at
                          ? formatDistanceToNow(new Date(u.last_login_at), { addSuffix: true, locale: es })
                          : 'Nunca'}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isSelf}
                          aria-label={`Eliminar ${u.full_name}`}
                          onClick={() => setToDelete(u)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {currentUser && (
        <CreateUserDialog
          open={showCreate}
          onOpenChange={setShowCreate}
          organizationId={currentUser.organization_id}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Eliminar usuario"
        description={`¿Eliminar a ${toDelete?.full_name ?? ''}? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar"
        variant="destructive"
        onConfirm={() => {
          if (toDelete) deleteUser.mutate(toDelete.id);
          setToDelete(null);
        }}
      />
    </div>
  );
}
