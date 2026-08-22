import { ProtectedAdminRoute } from "@/components/ProtectedAdminRoute";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import { TopNav } from "@/components/TopNav";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Clock3, Edit2, Eye, EyeOff, Loader2, Plus, RotateCcw, Trash2, UserRound, UserRoundX } from "lucide-react";
import { Fragment, FormEvent, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { roleLabel, type UserRole } from "@shared/userRoles";
import { ObservationFields, ObservationSummary } from "@/components/ObservationFields";

type ManagedUser = {
  id: number;
  name: string | null;
  login?: string | null;
  credentialLogin?: string | null;
  email: string | null;
  phone?: string | null;
  role: UserRole;
  managerId?: number | null;
  isPrimary?: boolean | null;
  active?: boolean | null;
  hasCredential?: boolean;
  publicNote?: string | null;
  privateNote?: string | null;
};

type UserForm = {
  name: string;
  login: string;
  password: string;
  email: string;
  phone: string;
  role: UserRole;
  active: boolean;
  publicNote: string;
  privateNote: string;
};

const emptyForm: UserForm = { name: "", login: "", password: "", email: "", phone: "", role: "user", active: true, publicNote: "", privateNote: "" };

export default function AdminUsers() {
  return (
    <ProtectedAdminRoute>
      <AdminUsersContent />
    </ProtectedAdminRoute>
  );
}

function AdminUsersContent() {
  const { user: currentUser } = useAuth();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const usersQuery = trpc.users.list.useQuery(undefined, { retry: false });
  const users = (usersQuery.data ?? []) as ManagedUser[];
  const technicians = useMemo(() => users.filter((item) => item.role !== "admin"), [users]);
  const managers = useMemo(() => [...users.filter((item) => item.role === "admin")].sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)) || (a.name || "").localeCompare(b.name || "")), [users]);
  const displayUsers = useMemo(() => [...managers, ...technicians], [managers, technicians]);

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<ManagedUser | null>(null);
  const [formData, setFormData] = useState<UserForm>(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [revealingUser, setRevealingUser] = useState<ManagedUser | null>(null);
  const [managerPasswordInput, setManagerPasswordInput] = useState("");
  const [revealedPasswordValue, setRevealedPasswordValue] = useState<string | null>(null);

  const revealMutation = trpc.users.revealPassword.useMutation({
    onSuccess: (res: any) => {
      setRevealedPasswordValue(res.password);
    },
    onError: (err: any) => {
      toast.error(err.message || "Erro ao verificar senha do gestor.");
    },
  });

  const resetForm = () => setFormData(emptyForm);
  const openCreate = (role: UserRole = "user") => {
    setFormData({ ...emptyForm, role });
    setShowCreateDialog(true);
  };
  const openEdit = (item: ManagedUser) => {
    setFormData({
      name: item.name ?? "",
      login: item.credentialLogin || item.login || "",
      password: "",
      email: item.email ?? "",
      phone: item.phone ?? "",
      role: item.role,
      active: item.active !== false,
      publicNote: item.publicNote ?? "",
      privateNote: item.privateNote ?? "",
    });
    setEditingUser(item);
  };

  const refreshUsers = async () => {
    await utils.users.list.invalidate();
  };

  const createUser = trpc.users.create.useMutation({
    onSuccess: async () => {
      toast.success(formData.role === "admin" ? "Gestor cadastrado com sucesso." : `${roleLabel(formData.role)} cadastrado com sucesso.`);
      setShowCreateDialog(false);
      resetForm();
      await refreshUsers();
    },
    onError: (error) => toast.error(error.message || "Não foi possível cadastrar o técnico."),
  });

  const updateUser = trpc.users.update.useMutation({
    onSuccess: async () => {
      toast.success("Dados atualizados com sucesso.");
      setEditingUser(null);
      await refreshUsers();
    },
    onError: (error) => toast.error(error.message || "Não foi possível atualizar o técnico."),
  });

  const setActive = trpc.users.setActive.useMutation({
    onSuccess: async (_, variables) => {
      toast.success(variables.active ? "Acesso reativado." : "Acesso desativado.");
      await refreshUsers();
    },
    onError: (error) => toast.error(error.message || "Não foi possível alterar o status."),
  });

  const deleteUser = trpc.users.delete.useMutation({
    onSuccess: async () => {
      toast.success("Usuário excluído definitivamente e itens devolvidos ao estoque.");
      setDeletingUser(null);
      await refreshUsers();
    },
      onError: (error) => toast.error(error.message || "Não foi possível excluir o usuário."),
  });

  const isSaving = createUser.isPending || updateUser.isPending;

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    createUser.mutate({
      name: formData.name,
      login: formData.login,
      password: formData.password,
      email: formData.email || undefined,
      phone: formData.phone || undefined,
      role: formData.role,
      publicNote: formData.publicNote || undefined,
      privateNote: formData.privateNote || undefined,
    });
  };

  const handleUpdate = (event: FormEvent) => {
    event.preventDefault();
    if (!editingUser) return;
    updateUser.mutate({
      id: editingUser.id,
      name: formData.name,
      login: formData.login,
      password: formData.password || undefined,
      email: formData.email || undefined,
      phone: formData.phone || undefined,
      role: formData.role,
      active: formData.active,
      publicNote: formData.publicNote || undefined,
      privateNote: formData.privateNote || undefined,
    });
  };

  const isTargetingAdmin = formData.role === "admin";
  const canManageCredentials = currentUser?.isPrimary || !isTargetingAdmin;
  const canChangeRole = Boolean(currentUser?.isPrimary || !isTargetingAdmin);

  const renderForm = (mode: "create" | "edit") => (
    <form onSubmit={mode === "create" ? handleCreate : handleUpdate} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${mode}-name`}>Nome completo</Label>
          <Input id={`${mode}-name`} autoComplete="name" placeholder="João Silva" value={formData.name} onChange={(event) => setFormData({ ...formData, name: event.target.value })} required minLength={2} />
        </div>
        {canManageCredentials && (
          <div className="space-y-2">
            <Label htmlFor={`${mode}-login`}>Login de acesso</Label>
            <Input id={`${mode}-login`} autoComplete="username" placeholder="joao.silva" value={formData.login} onChange={(event) => setFormData({ ...formData, login: event.target.value })} required={canManageCredentials} minLength={2} />
          </div>
        )}
        {canManageCredentials && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor={`${mode}-password`}>Senha {mode === "edit" ? "(deixe em branco para manter)" : ""}</Label>
              {mode === "edit" && editingUser && (currentUser?.isPrimary || editingUser.role !== "admin") && (
                <button type="button" onClick={() => { setRevealingUser(editingUser); setManagerPasswordInput(""); setRevealedPasswordValue(null); }} className="text-xs font-bold text-[#3f5b4b] hover:underline flex items-center gap-1 bg-[#e9eee8] px-2 py-0.5 rounded">
                  🔑 Ver senha antiga
                </button>
              )}
            </div>
            <div className="relative">
              <Input id={`${mode}-password`} type={showPassword ? "text" : "password"} autoComplete={mode === "create" ? "new-password" : "current-password"} placeholder="••••••••" value={formData.password} onChange={(event) => setFormData({ ...formData, password: event.target.value })} required={mode === "create" && canManageCredentials} minLength={4} className="pr-10" />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700" title={showPassword ? "Ocultar senha" : "Ver senha"}>
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
        {!canManageCredentials && (
          <div className="sm:col-span-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 leading-relaxed">
            🔒 Apenas o gestor principal pode definir ou visualizar login e senha de outros gestores. Caso precise atualizar as credenciais deste gestor, solicite diretamente ao gestor principal.
          </div>
        )}
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${mode}-email`}>Email de contato (opcional)</Label>
          <Input id={`${mode}-email`} type="email" autoComplete="email" placeholder="joao@empresa.com" value={formData.email} onChange={(event) => setFormData({ ...formData, email: event.target.value })} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`${mode}-phone`}>Telefone</Label>
          <Input id={`${mode}-phone`} autoComplete="tel" placeholder="(11) 99999-9999" value={formData.phone} onChange={(event) => setFormData({ ...formData, phone: event.target.value })} />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label>Perfil de acesso</Label>
          {canChangeRole ? (
            <Select value={formData.role} onValueChange={(value: UserRole) => setFormData({ ...formData, role: value })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {currentUser?.isPrimary && <SelectItem value="admin">Gestor</SelectItem>}
                <SelectItem value="user">Técnico</SelectItem>
                <SelectItem value="auxiliar_tecnico">Auxiliar Técnico</SelectItem>
                <SelectItem value="tecnico_infra">Técnico Infra</SelectItem>
              </SelectContent>
            </Select>
          ) : (
            <Input value={roleLabel(formData.role)} disabled className="bg-slate-100 text-slate-700 font-medium" />
          )}
          <p className="text-xs text-slate-500">O Gestor tem acesso administrativo completo à própria equipe; os demais perfis permanecem operacionais.</p>
        </div>
        <ObservationFields publicValue={formData.publicNote} privateValue={formData.privateNote} onPublicChange={(publicNote) => setFormData({ ...formData, publicNote })} onPrivateChange={(privateNote) => setFormData({ ...formData, privateNote })} showPrivate={Boolean(currentUser?.role === "admin")} publicPlaceholder="Informação de contato, contexto operacional ou aviso para a equipe..." />
        {mode === "edit" && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2">
            <div>
              <p className="text-sm font-medium">Acesso ativo</p>
              <p className="text-xs text-slate-500">Permite entrar e aparecer na operação.</p>
            </div>
            <Switch checked={formData.active} onCheckedChange={(active) => setFormData({ ...formData, active })} disabled={editingUser?.id === currentUser?.id} aria-label="Ativar acesso" />
          </div>
        )}
      </div>
      <Button type="submit" disabled={isSaving} className="w-full bg-[#3f5b4b] text-white hover:bg-[#31483c]">
        {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : mode === "create" ? <Plus className="mr-2 h-4 w-4" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
        {isSaving ? "Salvando..." : mode === "create" ? `Cadastrar ${roleLabel(formData.role).toLowerCase()}` : "Salvar alterações"}
      </Button>
    </form>
  );

  return (
    <div className="min-h-screen bg-[#f7f5ef] text-[#25352f]">
      <TopNav />
      <div className="px-4 py-6 md:px-8 md:py-10 mx-auto max-w-[1440px] space-y-8">
        <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div className="flex items-start gap-4">
            <Button variant="outline" size="icon" className="mt-1 rounded-xl border-[#d6ddd6] bg-white" onClick={() => setLocation("/")} aria-label="Voltar para o painel">
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#b26a32]">Logins / acessos</p>
              <h1 className="text-3xl font-semibold tracking-[-0.04em] md:text-5xl">Gestores e técnicos, cada um no seu acesso.</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c7c73]">Seu login principal permanece destacado. Gestores adicionais veem somente a própria equipe, materiais, EPIs, veículos e escala.</p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row"><Button onClick={() => openCreate("user")} className="h-11 rounded-xl bg-[#3f5b4b] px-5 text-white shadow-sm hover:bg-[#31483c]"><Plus className="mr-2 h-4 w-4" /> Novo técnico</Button>{currentUser?.isPrimary && <Button onClick={() => openCreate("admin")} variant="outline" className="h-11 rounded-xl border-[#d6ddd6] bg-white px-5"><Plus className="mr-2 h-4 w-4" /> Novo gestor</Button>}</div>
        </header>

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-[#e2e5dc] bg-white shadow-[0_12px_40px_rgba(44,68,54,.06)]"><CardContent className="p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a91]">Total de logins</p><p className="mt-2 text-3xl font-semibold">{users.length}</p></CardContent></Card>
          <Card className="border-[#e2e5dc] bg-white shadow-[0_12px_40px_rgba(44,68,54,.06)]"><CardContent className="p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a91]">Gestores</p><p className="mt-2 text-3xl font-semibold">{managers.length}</p></CardContent></Card>
          <Card className="border-[#e2e5dc] bg-white shadow-[0_12px_40px_rgba(44,68,54,.06)]"><CardContent className="p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a91]">Técnicos</p><p className="mt-2 text-3xl font-semibold">{technicians.length}</p></CardContent></Card>
          <Card className="border-[#e2e5dc] bg-white shadow-[0_12px_40px_rgba(44,68,54,.06)]"><CardContent className="p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a91]">Acessos ativos</p><p className="mt-2 text-3xl font-semibold">{users.filter((item) => item.active !== false).length}</p></CardContent></Card>
        </section>

        <Card className="overflow-hidden border-[#e2e5dc] bg-white shadow-[0_16px_50px_rgba(44,68,54,.07)]">
          <CardHeader className="border-b border-[#edf0e9] px-5 py-5 md:px-7"><CardTitle className="flex items-center gap-2 text-lg"><UserRound className="h-5 w-5 text-[#3f5b4b]" /> Equipe cadastrada</CardTitle></CardHeader>
          <CardContent className="p-0">
            {usersQuery.isLoading ? (
              <div className="flex items-center justify-center gap-2 px-6 py-16 text-sm text-[#6c7c73]"><Loader2 className="h-4 w-4 animate-spin" /> Carregando equipe...</div>
            ) : usersQuery.error ? (
              <div className="px-6 py-16 text-center"><p className="font-medium text-[#9a4d3b]">Não foi possível carregar a equipe.</p><p className="mt-2 text-sm text-[#6c7c73]">{usersQuery.error.message}</p><Button variant="outline" className="mt-5" onClick={() => usersQuery.refetch()}>Tentar novamente</Button></div>
            ) : users.length === 0 ? (
              <div className="px-6 py-16 text-center"><UserRoundX className="mx-auto h-10 w-10 text-[#b8c4ba]" /><p className="mt-4 font-medium">Nenhum usuário cadastrado.</p><p className="mt-2 text-sm text-[#6c7c73]">Comece criando o primeiro técnico.</p><Button onClick={() => openCreate("user")} className="mt-5 bg-[#3f5b4b] text-white hover:bg-[#31483c]"><Plus className="mr-2 h-4 w-4" /> Cadastrar primeiro técnico</Button></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px]">
                  <thead className="bg-[#fbfcf9]"><tr className="border-b border-[#edf0e9] text-left text-[11px] uppercase tracking-[0.14em] text-[#8b9a91]"><th className="px-6 py-4 font-semibold">Pessoa</th><th className="px-6 py-4 font-semibold">Contato</th><th className="px-6 py-4 font-semibold">Perfil</th><th className="px-6 py-4 font-semibold">Status</th><th className="px-6 py-4 font-semibold">Observações</th><th className="px-6 py-4 text-right font-semibold">Ações</th></tr></thead>
                  <tbody>{displayUsers.map((item) => {
                    const active = item.active !== false;
                    const isCurrentUser = item.id === currentUser?.id;
                    const firstManagerId = managers[0]?.id;
                    const firstTechnicianId = technicians[0]?.id;
                    const isGroupStart = item.id === firstManagerId || item.id === firstTechnicianId;
                    const groupLabel = item.role === "admin" ? "Gestores" : "Equipe operacional";
                    return <Fragment key={item.id}>{isGroupStart && <tr className="bg-[#f7f8f4]"><td colSpan={6} className="px-6 py-3 text-xs font-bold uppercase tracking-[0.15em] text-[#6c7c73]">{groupLabel}</td></tr>}<tr className="border-b border-[#f0f2ed] transition-colors hover:bg-[#fcfdfb]">
                      <td className="px-6 py-5"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e9eee8] font-semibold text-[#3f5b4b]">{(item.name?.trim().charAt(0) || "?").toUpperCase()}</div><div><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-[#25352f]">{item.name || "Sem nome"}</p>{item.isPrimary && <Badge className="bg-[#e8eefc] text-[#315bb6]">Principal</Badge>}</div><p className="text-xs text-[#8b9a91]">ID #{item.id}</p></div></div></td>
                      <td className="px-6 py-5">
                        <p className="text-sm font-medium text-[#25352f]">Login: <span className="font-mono text-xs bg-[#e9eee8] px-1.5 py-0.5 rounded text-[#3f5b4b]">{item.credentialLogin || item.login || "—"}</span></p>
                        <p className="mt-1 text-xs text-[#53665b]">Email: {item.email || "Não informado"}</p>
                        <p className="mt-0.5 text-xs text-[#8b9a91]">{item.phone || "Telefone não informado"}</p>
                      </td>
                      <td className="px-6 py-5"><Badge className={item.role === "admin" ? "bg-[#f7eadf] text-[#925528]" : "bg-[#e8f0e8] text-[#3f5b4b]"}>{roleLabel(item.role)}</Badge></td>
                      <td className="px-6 py-5"><div className={`inline-flex items-center gap-2 text-xs font-semibold ${active ? "text-[#3f7255]" : "text-[#8b9a91]"}`}>{active ? <CheckCircle2 className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}{active ? "Ativo" : "Inativo"}</div></td>
                      <td className="px-6 py-5 align-top"><ObservationSummary publicNote={item.publicNote} privateNote={item.privateNote} canViewPrivate={currentUser?.role === "admin"} className="min-w-[210px]" /></td>
                      <td className="px-6 py-5"><div className="flex justify-end gap-2"><Button size="sm" variant="outline" className="h-9 rounded-lg border-[#d6ddd6]" onClick={() => openEdit(item)}><Edit2 className="mr-2 h-3.5 w-3.5" /> Editar</Button><Button size="sm" variant="outline" className="h-9 rounded-lg border-[#d6ddd6]" disabled={setActive.isPending || isCurrentUser} onClick={() => setActive.mutate({ id: item.id, active: !active })}>{active ? <UserRoundX className="mr-2 h-3.5 w-3.5" /> : <RotateCcw className="mr-2 h-3.5 w-3.5" />}{active ? "Desativar" : "Reativar"}</Button>{item.role !== "admin" && <Button size="sm" variant="outline" className="h-9 rounded-lg border-[#eed4ce] text-[#9a4d3b] hover:bg-[#fff5f2]" disabled={deleteUser.isPending || isCurrentUser} onClick={() => setDeletingUser(item)}><Trash2 className="mr-2 h-3.5 w-3.5" /> Excluir</Button>}</div></td>
                    </tr></Fragment>;
                  })}</tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Novo {roleLabel(formData.role).toLowerCase()}</DialogTitle><DialogDescription>{formData.role === "admin" ? "Crie um gestor com acesso total e uma equipe própria." : "Adicione um profissional à equipe selecionada."}</DialogDescription></DialogHeader>{renderForm("create")}</DialogContent></Dialog>
      <Dialog open={Boolean(editingUser)} onOpenChange={(open) => !open && setEditingUser(null)}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Editar {roleLabel(editingUser?.role).toLowerCase()}</DialogTitle><DialogDescription>Atualize os dados e o status de acesso de {editingUser?.name || "este usuário"}.</DialogDescription></DialogHeader>{renderForm("edit")}</DialogContent></Dialog>
      <AlertDialog open={Boolean(deletingUser)} onOpenChange={(open) => !open && setDeletingUser(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Confirmar exclusão definitiva?</AlertDialogTitle><AlertDialogDescription>O técnico <strong>{deletingUser?.name || "selecionado"}</strong> será excluído permanentemente. As credenciais serão apagadas e todos os EPIs, ferramentas e veículos vinculados voltarão ao estoque do gestor com uma observação de devolução. Esta ação não pode ser desfeita.</AlertDialogDescription></AlertDialogHeader><div className="flex justify-end gap-3"><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="bg-[#9a4d3b] hover:bg-[#803e31]" disabled={deleteUser.isPending} onClick={() => deletingUser && deleteUser.mutate({ id: deletingUser.id })}>{deleteUser.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}Excluir definitivamente</AlertDialogAction></div></AlertDialogContent></AlertDialog>

      {/* Modal para Revelar Senha Mediante Confirmação do Gestor */}
      <Dialog open={!!revealingUser} onOpenChange={(open) => { if (!open) setRevealingUser(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Visualizar senha de {revealingUser?.name}</DialogTitle>
            <DialogDescription>
              Por motivos de segurança, digite a sua <strong>senha de acesso como Gestor</strong> para revelar a senha cadastrada para este usuário.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Sua senha de Gestor</Label>
              <Input type="password" placeholder="Digite sua senha de gestor" value={managerPasswordInput} onChange={(e) => setManagerPasswordInput(e.target.value)} />
            </div>
            {revealedPasswordValue !== null && (
              <div className="rounded-xl bg-[#e9eee8] p-4 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#3f5b4b]">Senha cadastrada</p>
                <p className="mt-1 font-mono text-lg font-bold text-[#25352f]">{revealedPasswordValue}</p>
              </div>
            )}
          </div>
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="outline" onClick={() => setRevealingUser(null)}>Fechar</Button>
            {revealedPasswordValue === null && (
              <Button disabled={!managerPasswordInput || revealMutation.isPending} onClick={() => {
                if (revealingUser) {
                  revealMutation.mutate({ userId: revealingUser.id, managerPassword: managerPasswordInput });
                }
              }} className="bg-[#3f5b4b] text-white hover:bg-[#31483c]">
                {revealMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Revelar senha
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
