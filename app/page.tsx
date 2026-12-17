"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Activity, AlertTriangle, Archive, Building2, CalendarDays, CheckCircle2, CreditCard, LayoutDashboard,
  LogOut, Menu, Plus, RefreshCw, Search, Trash2, Users, Wallet,
  X, ArrowDownCircle, ArrowUpCircle, SlidersHorizontal, Pencil, Grid2X2, List, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronDown
} from "lucide-react";

type Company = { id: string; nome: string; tipo?: string | null };
type Client = {
  id: string; empresa_id: string; nome: string; indicacao: string | null;
  mac: string | null; servidor: string | null; aplicativo: string | null; valor_aplicativo: number | null; chave: string | null; tv: string | null; observacoes: string | null;
  app_vencimento: string | null; app_vencimento2: string | null; status: string; arquivado_em: string | null; created_at?: string;
};
type Payment = {
  id: string; empresa_id: string; cliente_id: string | null; categoria: string | null; valor: number;
  data_vencimento: string | null; data_pagamento: string | null; created_at?: string;
  forma_pagamento: string | null; status: string; descricao: string | null; observacoes: string | null;
};
type Expense = {
  id: string; empresa_id: string; descricao: string; categoria: string | null;
  valor: number; data_vencimento: string | null; data_pagamento: string | null; created_at?: string;
  forma_pagamento: string | null; status: string; observacoes: string | null;
};
type MonthlyClientHistory = { empresa_id: string; reference_month: string; total_clientes: number; clientes_ativos: number; clientes_vencidos: number; clientes_vencendo: number; clientes_novos: number; clientes_arquivados: number; captured_at: string };
type Subscription = {
  id: string; cliente_id: string; nome_plano: string; quantidade_telas: number;
  valor: number; periodicidade: string; data_vencimento: string; status: string;
  cobranca_status: "pago" | "recebido" | "em_aberto"; recebido_em: string | null;
};

const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value || 0));
const getObservationColor = (value: string | null) => {
  const text = String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  if (!text) return "text-slate-300";
  if (/\b(nao pagou|falta pagar|vencid[oa]?|em aberto|pendente|aguardando pagamento|nao realizado|nao recebido)\b/.test(text)) return "text-red-400";
  if (/\b(vai pagar|pagara|pagar dia|paga dia|vai renovar|renovara|depois|aguardando retorno|aguardando resposta|pediu prazo|prometeu pagar|combinou|retornar|retorno)\b/.test(text)) return "text-amber-400";
  if (/\b(pago|paga|pagou|quitado|quitada|recebido|recebida|renovado|renovada)\b/.test(text)) return "text-emerald-400";
  return "text-sky-400";
};
const formatDate = (value: string | null) => { if (!value) return "—"; const raw = value.trim().slice(0, 10); const parts = raw.split("-"); if (parts.length === 3 && parts[0].length === 4) return `${parts[2]}/${parts[1]}/${parts[0]}`; return raw; };
const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};
const VISIONTV_LOGO = "/visiontv-logo.svg";

export default function Home() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"inicio" | "clientes" | "financeiro">("inicio");
  const [refreshSelected, setRefreshSelected] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [clients, setClients] = useState<Client[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [monthlyClientHistory, setMonthlyClientHistory] = useState<MonthlyClientHistory[]>([]);
  const [clientReceivedMode, setClientReceivedMode] = useState<"mensal" | "anual" | "todos">("mensal");
  const [clientReceivedMonth, setClientReceivedMonth] = useState(String(new Date().getMonth()+1).padStart(2,"0"));
  const [clientReceivedYear, setClientReceivedYear] = useState(String(new Date().getFullYear()));
  const [overviewPeriodManual, setOverviewPeriodManual] = useState(false);
  const observedOverviewPeriodRef = useRef(`${new Date().getFullYear()}-${String(new Date().getMonth()+1).padStart(2,"0")}`);
  const [search, setSearch] = useState("");
  const clientTableScrollRef = useRef<HTMLDivElement>(null);
  const clientTableDragRef = useRef<{ pointerId: number; startX: number; scrollLeft: number; moved: boolean } | null>(null);
  const isPointOverClientText = (cell: HTMLElement, x: number, y: number) => {
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const value = node.textContent || "";
      for (let index = 0; index < value.length; index++) {
        if (/\\s/.test(value[index])) continue;
        const range = document.createRange();
        range.setStart(node, index);
        range.setEnd(node, index + 1);
        for (const rect of Array.from(range.getClientRects())) {
          if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true;
        }
      }
    }
    return false;
  };
  const [isDraggingClientTable, setIsDraggingClientTable] = useState(false);
  const [isOverClientTableText, setIsOverClientTableText] = useState(false);
  const [clientForm, setClientForm] = useState({ nome: "", indicacao: "", mac: "", servidor: "", aplicativo: "", valor_aplicativo: "", chave: "", tv: "", observacoes: "", app_vencimento: "", app_vencimento2: "", status: "ativo", plano: "", telas: "1", valor: "", periodicidade: "mensal", vencimento: "" });
  const [paymentForm, setPaymentForm] = useState({ categoria: "", descricao: "", valor: "", data_vencimento: "", data_pagamento: today(), forma_pagamento: "pix", status: "pago", observacoes: "" });
  const [expenseForm, setExpenseForm] = useState({ descricao: "", categoria: "", valor: "", data_vencimento: "", data_pagamento: "", forma_pagamento: "pix", status: "pendente", observacoes: "" });
  const [showClientForm, setShowClientForm] = useState(false);
  const [clientActionTarget, setClientActionTarget] = useState<Client | null>(null);
  const [editingClient, setEditingClient] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("todos");
  const [appFilter, setAppFilter] = useState("todos");
  const [planFilter, setPlanFilter] = useState("todos");
  const [dueFrom, setDueFrom] = useState("");
  const [dueTo, setDueTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [clientPage, setClientPage] = useState(1);
  const [clientPageSize, setClientPageSize] = useState(10);
  const [clientView, setClientView] = useState<"list" | "grid">("list");
  const [clientSort, setClientSort] = useState("due");
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [showNewEntryMenu, setShowNewEntryMenu] = useState(false);
  const [showFinanceFilterMenu, setShowFinanceFilterMenu] = useState(false);
  const [financeFilter, setFinanceFilter] = useState<"todos" | "recebimentos" | "despesas">("todos");
  const [showAllFinanceEntries, setShowAllFinanceEntries] = useState(false);
  const [editingPayment, setEditingPayment] = useState<string | null>(null);
  const [editingExpense, setEditingExpense] = useState<string | null>(null);
  const [financeView, setFinanceView] = useState<"recebimentos" | "despesas">("recebimentos");
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [showCompanyMenu, setShowCompanyMenu] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [periodMonth, setPeriodMonth] = useState(() => new Date().getMonth() + 1);
  const [periodYear, setPeriodYear] = useState(() => new Date().getFullYear());
  const [periodManual, setPeriodManual] = useState(false);
  const localDateString = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  const currentMonthStart = () => { const d = new Date(); return localDateString(new Date(d.getFullYear(), d.getMonth(), 1)); };
  const currentMonthEnd = () => { const d = new Date(); return localDateString(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
  const [dateFrom, setDateFrom] = useState(currentMonthStart);
  const [dateTo, setDateTo] = useState(currentMonthEnd);
  const [appliedDateFrom, setAppliedDateFrom] = useState(currentMonthStart);
  const [appliedDateTo, setAppliedDateTo] = useState(currentMonthEnd);

  useEffect(() => {
    const syncAutomaticPeriods = () => {
      const now = new Date();
      const currentOverviewPeriod = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
      const overviewMonthChanged = observedOverviewPeriodRef.current !== currentOverviewPeriod;
      if (overviewMonthChanged) {
        observedOverviewPeriodRef.current = currentOverviewPeriod;
        setOverviewPeriodManual(false);
        setClientReceivedMonth(String(now.getMonth()+1).padStart(2,"0"));
        setClientReceivedYear(String(now.getFullYear()));
      } else if (!overviewPeriodManual) {
        setClientReceivedMonth(String(now.getMonth()+1).padStart(2,"0"));
        setClientReceivedYear(String(now.getFullYear()));
      }
      if (!periodManual) {
        const from = localDateString(new Date(now.getFullYear(), now.getMonth(), 1));
        const to = localDateString(new Date(now.getFullYear(), now.getMonth()+1, 0));
        setDateFrom(from); setDateTo(to);
        setAppliedDateFrom(from); setAppliedDateTo(to);
      }
    };
    syncAutomaticPeriods();
    const timer = window.setInterval(syncAutomaticPeriods, 60_000);
    return () => window.clearInterval(timer);
  }, [overviewPeriodManual, periodManual]);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const u = data.session?.user;
      setUser(u ? { id: u.id, email: u.email ?? "" } : null);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      const u = session?.user;
      setUser(u ? { id: u.id, email: u.email ?? "" } : null);
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => { if (user) void loadData(); }, [user]);

  async function loadData(): Promise<boolean> {
    setError("");
    setRefreshing(true);
    try {
      const [c, cl, p, e, s, history] = await Promise.all([
        supabase.from("empresas").select("id,nome,tipo").order("nome"),
        supabase.from("clientes").select("id,empresa_id,nome,indicacao,mac,servidor,aplicativo,valor_aplicativo,chave,tv,observacoes,app_vencimento,app_vencimento2,status,arquivado_em,created_at").order("nome"),
        supabase.from("pagamentos").select("id,empresa_id,cliente_id,categoria,valor,data_vencimento,data_pagamento,forma_pagamento,status,descricao,observacoes,created_at").order("created_at", { ascending: false }),
        supabase.from("despesas").select("id,empresa_id,descricao,categoria,valor,data_vencimento,data_pagamento,forma_pagamento,status,observacoes,created_at").order("created_at", { ascending: false }),
        supabase.from("assinaturas").select("id,cliente_id,nome_plano,quantidade_telas,valor,periodicidade,data_vencimento,status,cobranca_status,recebido_em").order("data_vencimento"),
        supabase.from("historico_clientes_mensal").select("empresa_id,reference_month,total_clientes,clientes_ativos,clientes_vencidos,clientes_vencendo,clientes_novos,clientes_arquivados,captured_at").order("reference_month")
      ]);
      const firstError = c.error || cl.error || p.error || e.error || s.error || history.error;
      if (firstError) {
        setError("Não foi possível carregar todos os dados: " + firstError.message);
        return false;
      }
      const cs = (c.data ?? []) as Company[];
      setCompanies(cs);
      setCompanyId((current) => current || cs[0]?.id || "");
      setClients((cl.data ?? []) as Client[]);
      setPayments((p.data ?? []) as Payment[]);
      setExpenses((e.data ?? []) as Expense[]);
      setSubscriptions((s.data ?? []) as Subscription[]);
      setMonthlyClientHistory((history.data ?? []) as MonthlyClientHistory[]);
      return true;
    } catch (err) {
      setError("Falha ao atualizar os dados. Verifique sua conexão e tente novamente.");
      return false;
    } finally {
      setRefreshing(false);
    }
  }

  async function refreshData() {
    setRefreshSelected(true);
    const success = await loadData();
    if (success) setNotice("Dados atualizados com sucesso.");
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError("Não foi possível entrar. Confira o e-mail e a senha.");
    setBusy(false);
  }
  async function signOut() { await supabase.auth.signOut(); setUser(null); }

  async function updatePassword(event: React.FormEvent) {
    event.preventDefault(); setError(""); setNotice("");
    if (newPassword.length < 8) { setError("A nova senha precisa ter pelo menos 8 caracteres."); return; }
    if (newPassword !== confirmPassword) { setError("As senhas não coincidem."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) setError("Não foi possível alterar a senha: " + error.message);
    else { setRecoveryMode(false); setNewPassword(""); setConfirmPassword(""); setNotice("Senha alterada com sucesso."); }
    setBusy(false);
  }

  async function addCompany(event: React.FormEvent) {
    event.preventDefault();
    if (!user || !companyName.trim()) return;
    setBusy(true); setError(""); setNotice("");
    if (editingCompanyId) {
      const { data, error } = await supabase.from("empresas").update({ nome: companyName.trim() }).eq("id", editingCompanyId).select("id,nome,tipo").single();
      if (error) setError("Não foi possível alterar a empresa: " + error.message);
      else { setCompanies(old => old.map(c => c.id === data.id ? data as Company : c)); setNotice("Dados da empresa atualizados."); setShowCompanyForm(false); setEditingCompanyId(null); setCompanyName(""); }
    } else {
      const { data, error } = await supabase.from("empresas").insert({ owner_id: user.id, nome: companyName.trim(), tipo: "empresa" }).select("id,nome,tipo").single();
      if (error) setError(error.message);
      else { setCompanies(old => [...old, data as Company]); setCompanyId(data.id); setCompanyName(""); setShowCompanyForm(false); setNotice("Empresa cadastrada."); }
    }
    setBusy(false);
  }
  function openCompanyEditor() {
    const current = companies.find(c => c.id === companyId);
    if (!current) { setError("Selecione uma empresa primeiro."); return; }
    setEditingCompanyId(current.id); setCompanyName(current.nome); setShowCompanyForm(true); setShowCompanyMenu(false);
  }
  async function deleteCompany() {
    const current = companies.find(c => c.id === companyId);
    if (!current) return;
    if (!window.confirm(`Deseja excluir a empresa "${current.nome}"? A exclusão só será permitida se não houver registros vinculados.`)) return;
    setBusy(true); setError(""); setNotice("");
    const { error } = await supabase.from("empresas").delete().eq("id", current.id);
    if (error) setError("Não foi possível excluir. Verifique se existem clientes ou lançamentos vinculados. Nenhum registro relacionado foi apagado.");
    else {
      const remaining = companies.filter(c => c.id !== current.id);
      setCompanies(remaining); setCompanyId(remaining[0]?.id || ""); setNotice("Empresa excluída.");
    }
    setBusy(false); setShowCompanyMenu(false);
  }

  async function addClient(event: React.FormEvent) {
    event.preventDefault();
    if (!user || !companyId) { setError("Cadastre ou selecione uma empresa antes de incluir clientes."); return; }
    if (busy) return;
    const clientIdBeingEdited = editingClient;
    setBusy(true); setError(""); setNotice("");
    const payload = { owner_id: user.id, empresa_id: companyId, nome: clientForm.nome.trim(), indicacao: clientForm.indicacao.trim() || null, mac: clientForm.mac || null, servidor: clientForm.servidor || null, aplicativo: clientForm.aplicativo || null, valor_aplicativo: clientForm.valor_aplicativo ? Number(clientForm.valor_aplicativo) : null, chave: clientForm.chave || null, tv: clientForm.tv || null, observacoes: clientForm.observacoes || null, app_vencimento: clientForm.app_vencimento || null, app_vencimento2: clientForm.app_vencimento2 || null, status: clientForm.status, ...(clientIdBeingEdited ? { arquivado_em: null } : {}) };
    const request = clientIdBeingEdited ? supabase.from("clientes").update(payload).eq("id", clientIdBeingEdited) : supabase.from("clientes").insert(payload);
    const { data, error } = await request.select("id,empresa_id,nome,indicacao,mac,servidor,aplicativo,observacoes,app_vencimento,app_vencimento2,status").single();
    if (error) setError(error.message);
    else {
      if (clientForm.plano && clientForm.valor && clientForm.vencimento) {
        const currentSub = getLatestClientSubscription(data.id);
        const isNewActivation = !currentSub;
        const subscriptionPayload = {
          owner_id: user.id, empresa_id: companyId, cliente_id: data.id,
          nome_plano: clientForm.plano, quantidade_telas: Number(clientForm.telas),
          valor: Number(clientForm.valor), periodicidade: clientForm.periodicidade,
          data_inicio: today(), data_vencimento: clientForm.vencimento,
          status: "ativa",
          ...(isNewActivation ? { cobranca_status: "pago", recebido_em: today() } : {})
        };
        const todayDate = new Date(today() + "T12:00:00");
        const currentDueDate = currentSub ? new Date(currentSub.data_vencimento + "T12:00:00") : null;
        const daysToCurrentDue = currentDueDate
          ? Math.ceil((currentDueDate.getTime() - todayDate.getTime()) / 86400000)
          : null;
        const changedValueOrDueDate = !!currentSub && (
          Number(currentSub.valor) !== Number(clientForm.valor) ||
          currentSub.data_vencimento !== clientForm.vencimento
        );
        // Toda alteração de valor ou vencimento em uma assinatura ativa representa uma renovação.
        // Se o usuário restaurar exatamente o valor e o vencimento anteriores à última alteração,
        // desfazemos aquela renovação e restauramos também o status/data de recebimento originais.
        const renewalRegistered = !!currentSub &&
          currentSub.status === "ativa" &&
          changedValueOrDueDate;
        let subError: any = null;
        let renewalReverted = false;
        if (currentSub && currentSub.status === "ativa" && changedValueOrDueDate) {
          const { data: pendingHistory, error: historyReadError } = await supabase
            .from("historico_renovacoes")
            .select("id,estado_anterior")
            .eq("assinatura_id", currentSub.id)
            .eq("status", "pendente")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (historyReadError) {
            subError = historyReadError;
          } else {
            const previous = pendingHistory?.estado_anterior as Record<string, any> | undefined;
            const isRestoringPreviousPlan = !!pendingHistory && !!previous &&
              Number(previous.valor) === Number(clientForm.valor) &&
              previous.data_vencimento === clientForm.vencimento;
            if (isRestoringPreviousPlan) {
              const { error: restoreError } = await supabase.from("assinaturas").update({
                nome_plano: previous.nome_plano,
                quantidade_telas: previous.quantidade_telas,
                valor: previous.valor,
                periodicidade: previous.periodicidade,
                data_inicio: previous.data_inicio,
                data_vencimento: previous.data_vencimento,
                status: previous.status,
                cobranca_status: previous.cobranca_status,
                recebido_em: previous.recebido_em,
                observacoes: previous.observacoes ?? null
              }).eq("id", currentSub.id);
              if (restoreError) subError = restoreError;
              else {
                const { error: markError } = await supabase.from("historico_renovacoes")
                  .update({ status: "revertida", reverted_at: new Date().toISOString() })
                  .eq("id", pendingHistory.id);
                if (markError) subError = markError;
                else renewalReverted = true;
              }
            } else {
              const { error: updateError } = await supabase.from("assinaturas").update({
                ...subscriptionPayload,
                cobranca_status: "pago",
                recebido_em: today()
              }).eq("id", currentSub.id);
              if (updateError) subError = updateError;
              else {
                const { error: historyError } = await supabase.from("historico_renovacoes").insert({
                  owner_id: user.id,
                  empresa_id: companyId,
                  cliente_id: data.id,
                  assinatura_id: currentSub.id,
                  estado_anterior: currentSub,
                  estado_novo: { ...subscriptionPayload, cobranca_status: "pago", recebido_em: today() },
                  status: "pendente"
                });
                if (historyError) subError = historyError;
              }
            }
          }
        } else {
          const result = currentSub
            ? await supabase.from("assinaturas").update({
                ...subscriptionPayload,
                cobranca_status: currentSub.cobranca_status,
                recebido_em: currentSub.recebido_em
              }).eq("id", currentSub.id)
            : await supabase.from("assinaturas").insert(subscriptionPayload);
          subError = result.error;
        }
        if (subError) setError("Cliente salvo, mas a assinatura não foi atualizada corretamente: " + subError.message);
        else if (renewalReverted) setNotice("Alteração desfeita: valor, vencimento e recebimento anteriores restaurados. O recebimento da renovação foi retirado do resumo de Clientes.");
        else if (renewalRegistered) setNotice("Renovação registrada no resumo de Clientes como recebida hoje. O novo plano começa hoje e o Financeiro permanece separado.");
      }
      setClients((old) => clientIdBeingEdited
        ? old.map((client) => client.id === clientIdBeingEdited ? { ...client, ...data } as Client : client)
        : [data as Client, ...old.filter((client) => client.id !== data.id)]);
      setClientForm({ nome: "", indicacao: "", mac: "", servidor: "", aplicativo: "", valor_aplicativo: "", chave: "", tv: "", observacoes: "", app_vencimento: "", app_vencimento2: "", status: "ativo", plano: "", telas: "1", valor: "", periodicidade: "mensal", vencimento: "" });
      setShowClientForm(false); setEditingClient(null); setNotice(clientIdBeingEdited ? "Cliente atualizado." : "Cliente cadastrado.");
      await loadData();
    }
    setBusy(false);
  }

  async function confirmFinanceStatus(kind: "recebimento" | "despesa", id: string) {
    const isPayment = kind === "recebimento";
    const label = isPayment ? "recebimento" : "pagamento";
    if (!window.confirm(`Confirma que este ${label} foi realizado?`)) return;
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    const table = isPayment ? "pagamentos" : "despesas";
    const { data, error } = await supabase.from(table)
      .update({ status: "pago", data_pagamento: today() })
      .eq("id", id)
      .eq("status", "pendente")
      .select("id,status,data_pagamento")
      .single();
    if (error) {
      setError(`Não foi possível confirmar o ${label}: ` + error.message);
    } else if (isPayment) {
      setPayments(old => old.map(item => item.id === id ? { ...item, status: "pago", data_pagamento: data.data_pagamento } : item));
      setNotice("Recebimento confirmado e atualizado no financeiro.");
    } else {
      setExpenses(old => old.map(item => item.id === id ? { ...item, status: "pago", data_pagamento: data.data_pagamento } : item));
      setNotice("Despesa marcada como paga e atualizada no financeiro.");
    }
    setBusy(false);
    if (!error) await loadData();
  }

  async function addPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!user || !companyId) { setError("Cadastre ou selecione uma empresa primeiro."); return; }
    const amount = Number(paymentForm.valor);
    if (!Number.isFinite(amount) || amount <= 0) { setError("Informe um valor válido para o recebimento."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = { owner_id: user.id, empresa_id: companyId, categoria: paymentForm.categoria.trim() || null, valor: amount, descricao: paymentForm.descricao.trim() || "Recebimento", data_vencimento: paymentForm.data_vencimento || null, data_pagamento: paymentForm.status === "pago" ? (paymentForm.data_pagamento || today()) : null, forma_pagamento: paymentForm.forma_pagamento, status: paymentForm.status, observacoes: paymentForm.observacoes.trim() || null };
      const request = editingPayment ? supabase.from("pagamentos").update(payload).eq("id", editingPayment) : supabase.from("pagamentos").insert(payload);
      const { data, error } = await request.select("id,empresa_id,cliente_id,categoria,valor,data_vencimento,data_pagamento,forma_pagamento,status,descricao").single();
      if (error) throw error;
      setPayments((old) => editingPayment ? old.map(x => x.id === editingPayment ? data as Payment : x) : [data as Payment, ...old]);
      setPaymentForm({ categoria: "", descricao: "", valor: "", data_vencimento: "", data_pagamento: today(), forma_pagamento: "pix", status: "pago", observacoes: "" });
      setShowPaymentForm(false); setNotice(editingPayment ? "Recebimento atualizado." : "Recebimento registrado com sucesso."); setEditingPayment(null);
      await loadData();
    } catch (err) { setError("Não foi possível salvar o recebimento: " + (err instanceof Error ? err.message : "erro inesperado")); }
    finally { setBusy(false); }
  }

  async function addExpense(event: React.FormEvent) {
    event.preventDefault();
    if (!user || !companyId) { setError("Cadastre ou selecione uma empresa primeiro."); return; }
    const amount = Number(expenseForm.valor);
    if (!expenseForm.descricao.trim()) { setError("Informe a descrição da despesa."); return; }
    if (!Number.isFinite(amount) || amount <= 0) { setError("Informe um valor válido para a despesa."); return; }
    if (!expenseForm.categoria.trim()) { setError("Informe a categoria da despesa."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const payload = { owner_id: user.id, empresa_id: companyId, descricao: expenseForm.descricao.trim(), categoria: expenseForm.categoria.trim(), valor: amount, data_vencimento: expenseForm.data_vencimento || null, data_pagamento: expenseForm.status === "pago" ? (expenseForm.data_pagamento || today()) : null, forma_pagamento: expenseForm.forma_pagamento, status: expenseForm.status, observacoes: expenseForm.observacoes.trim() || null };
      const request = editingExpense ? supabase.from("despesas").update(payload).eq("id", editingExpense) : supabase.from("despesas").insert(payload);
      const { data, error } = await request.select("id,empresa_id,descricao,categoria,valor,data_vencimento,data_pagamento,forma_pagamento,status,observacoes").single();
      if (error) throw error;
      setExpenses((old) => editingExpense ? old.map(x => x.id === editingExpense ? data as Expense : x) : [data as Expense, ...old]);
      setExpenseForm({ descricao: "", categoria: "", valor: "", data_vencimento: "", data_pagamento: "", forma_pagamento: "pix", status: "pendente", observacoes: "" });
      setShowExpenseForm(false); setNotice(editingExpense ? "Despesa atualizada." : "Despesa registrada com sucesso."); setEditingExpense(null);
      await loadData();
    } catch (err) { setError("Não foi possível salvar a despesa: " + (err instanceof Error ? err.message : "erro inesperado")); }
    finally { setBusy(false); }
  }

  function getLatestClientSubscription(clientId: string) {
    return subscriptions
      .filter((item) => item.cliente_id === clientId)
      .sort((a, b) => b.data_vencimento.localeCompare(a.data_vencimento))[0];
  }

  function editClient(client: Client) {
    const sub = getLatestClientSubscription(client.id);
    setEditingClient(client.id);
    setClientForm({nome:client.nome,indicacao:client.indicacao??"",mac:client.mac??"",servidor:client.servidor??"",aplicativo:client.aplicativo??"",valor_aplicativo:client.valor_aplicativo==null?"":String(client.valor_aplicativo),chave:client.chave??"",tv:client.tv??"",observacoes:client.observacoes??"",app_vencimento:client.app_vencimento??"",app_vencimento2:client.app_vencimento2??"",status:client.status,plano:sub?.nome_plano??"",telas:String(sub?.quantidade_telas??1),valor:sub?String(sub.valor):"",periodicidade:sub?.periodicidade??"mensal",vencimento:sub?.data_vencimento??""});
    setShowClientForm(true);
  }
  async function renewClient(client: Client) {
    const sub = getLatestClientSubscription(client.id);
    if (!sub) { setError("Cadastre uma assinatura antes de renovar."); return; }
    // Prioriza a duração escrita no nome do plano (inclui planos de 2 meses);
    // se não encontrar, usa a periodicidade salva na assinatura.
    const planText = String(sub.nome_plano || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLowerCase();
    const namedMonths = planText.match(/(1|2|3|6|12)\\s*mes/);
    const monthsByPeriodicity: Record<string, number> = {
      mensal: 1, bimestral: 2, trimestral: 3, semestral: 6, anual: 12
    };
    const durationMonths = namedMonths
      ? Number(namedMonths[1])
      : (monthsByPeriodicity[sub.periodicidade] || 1);
    // Mantém a regra original: se renovar antes ou no vencimento,
    // usa a data de vencimento atual como base; se já venceu, usa hoje.
    // A duração escolhida é somada a essa data-base.
    const todayDate = new Date(today() + "T12:00:00");
    const previousDueDate = new Date(sub.data_vencimento + "T12:00:00");
    const base = previousDueDate > todayDate ? previousDueDate : todayDate;
    const originalDay = base.getDate();
    base.setDate(1);
    base.setMonth(base.getMonth() + durationMonths);
    const lastDayOfTargetMonth = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    base.setDate(Math.min(originalDay, lastDayOfTargetMonth));
    const due = base.getFullYear()+"-"+String(base.getMonth()+1).padStart(2,"0")+"-"+String(base.getDate()).padStart(2,"0");
    setBusy(true); setError("");
    const { error: subscriptionError } = await supabase.from("assinaturas").update({
      data_inicio: today(), data_vencimento: due, status:"ativa",
      cobranca_status:"pago", recebido_em:today()
    }).eq("id",sub.id);
    if (subscriptionError) { setError(subscriptionError.message); setBusy(false); return; }
    if (client.arquivado_em) {
      const { error: clientError } = await supabase.from("clientes").update({arquivado_em:null,status:"ativo"}).eq("id",client.id);
      if (clientError) {
        setError("A assinatura foi renovada, mas não foi possível retirar o cliente dos Arquivados: "+clientError.message);
        await loadData(); setBusy(false); return;
      }
    }
    setNotice("Renovação concluída. O novo prazo de "+durationMonths+" "+(durationMonths === 1 ? "mês" : "meses")+" começa hoje, com vencimento em "+formatDate(due)+".");
    await loadData(); setBusy(false);
  }
  async function toggleSubscriptionReceipt(client: Client) {
    const sub = subscriptions.filter(x => x.cliente_id === client.id).sort((a,b) => b.data_vencimento.localeCompare(a.data_vencimento))[0];
    if (!sub) { setError("Este cliente ainda não possui uma assinatura."); return; }
    const alreadyReceived = ["recebido", "pago"].includes(String(sub.cobranca_status)) && !!sub.recebido_em;
    setBusy(true); setError(""); setNotice("");
    const { error } = await supabase.from("assinaturas").update({
      cobranca_status: alreadyReceived ? "em_aberto" : "recebido",
      recebido_em: alreadyReceived ? null : today()
    }).eq("id", sub.id);
    if (error) setError("Não foi possível atualizar o recebimento: " + error.message);
    else setNotice(alreadyReceived ? "Pagamento desmarcado. O valor saiu do total recebido." : "Pagamento confirmado e incluído no total recebido de hoje.");
    await loadData(); setBusy(false);
  }

  async function deleteClient(client: Client) {
    if (!confirm("Excluir permanentemente este cliente e os registros vinculados a ele? Esta ação não poderá ser desfeita.")) return;
    setBusy(true); setError(""); setNotice("");
    const { error } = await supabase.from("clientes").delete().eq("id", client.id);
    if (error) setError(error.message);
    else { setClients((old) => old.filter((x) => x.id !== client.id)); setNotice("Cliente excluído permanentemente."); }
    setClientActionTarget(null); setBusy(false);
  }

  async function archiveClient(client: Client) {
    setBusy(true); setError(""); setNotice("");
    const { error } = await supabase.from("clientes").update({ arquivado_em: today() }).eq("id", client.id);
    if (error) setError("Não foi possível arquivar o cliente: " + error.message);
    else {
      setClients((old) => old.map((item) => item.id === client.id ? { ...item, arquivado_em: today() } : item));
      setNotice("Cliente arquivado. Você poderá localizá-lo no card Arquivados.");
    }
    setClientActionTarget(null); setBusy(false);
  }
  async function deleteFinance(table: "pagamentos" | "despesas", id: string) {
    if (!confirm("Deseja excluir este lançamento?")) return;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) setError(error.message);
    else { if (table === "pagamentos") setPayments((old) => old.filter((x) => x.id !== id)); else setExpenses((old) => old.filter((x) => x.id !== id)); setNotice("Lançamento excluído."); }
  }

  const filteredClients = useMemo(() => {
    const normalizeSearch = (value: unknown) =>
      String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("pt-BR")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    const query = normalizeSearch(search);
    const queryTerms = query.split(/\s+/).filter(Boolean);

    const rows = clients.filter((client) => {
      const clientSubscriptions = subscriptions
        .filter((item) => item.cliente_id === client.id)
        .sort((a, b) => b.data_vencimento.localeCompare(a.data_vencimento));
      const sub = clientSubscriptions[0];
      const days = sub
        ? Math.ceil((new Date(sub.data_vencimento + "T12:00:00").getTime() - new Date(today() + "T12:00:00").getTime()) / 86400000)
        : null;
      const status = client.arquivado_em || (days !== null && days <= -10)
        ? "arquivado"
        : days === null
          ? "sem_assinatura"
          : days < 0
            ? "vencido"
            : days <= 7
              ? "proximo"
              : "ativo";

      const searchableText = normalizeSearch([
        client.nome,
        client.mac,
        client.servidor,
        client.aplicativo,
        ...clientSubscriptions.flatMap((item) => [
          item.nome_plano,
          item.periodicidade,
          item.periodicidade === "mensal" ? "1 mes" : "",
          item.periodicidade === "trimestral" ? "3 meses" : "",
          item.periodicidade === "semestral" ? "6 meses" : "",
          item.periodicidade === "anual" ? "12 meses" : "",
        ]),
      ].join(" "));
      const matchesSearch = queryTerms.every((term) => searchableText.includes(term));

      return client.empresa_id === companyId
        && matchesSearch
        && (statusFilter === "todos" || status === statusFilter || (statusFilter === "ativo" && status === "sem_assinatura"))
        && (appFilter === "todos" || client.aplicativo === appFilter)
        && (planFilter === "todos" || sub?.periodicidade === planFilter)
        && (!dueFrom || (!!sub && sub.data_vencimento >= dueFrom))
        && (!dueTo || (!!sub && sub.data_vencimento <= dueTo));
    });

    return rows.sort((a, b) => {
      if (statusFilter === "proximo") {
        const da = subscriptions.filter((item) => item.cliente_id === a.id).map((item) => item.data_vencimento).sort().at(-1) ?? "9999-12-31";
        const db = subscriptions.filter((item) => item.cliente_id === b.id).map((item) => item.data_vencimento).sort().at(-1) ?? "9999-12-31";
        if (da !== db) return da.localeCompare(db);
      }
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [clients, companyId, search, subscriptions, statusFilter, appFilter, planFilter, dueFrom, dueTo]);
  const clientStatusCounts = useMemo(() => {
    const base = clients.filter(c => c.empresa_id === companyId);
    const daysFor = (c: Client) => { const s = subscriptions.filter(x=>x.cliente_id===c.id).sort((a,b)=>b.data_vencimento.localeCompare(a.data_vencimento))[0]; return s ? Math.ceil((new Date(s.data_vencimento+"T12:00:00").getTime()-new Date(today()+"T12:00:00").getTime())/86400000) : null; };
    return { total:base.length, archived:base.filter(c=>{const days=daysFor(c);return !!c.arquivado_em||(days!==null&&days<=-10);}).length, due:base.filter(c=>{const days=daysFor(c);return !c.arquivado_em&&days!==null&&days>=0&&days<=7;}).length, overdue:base.filter(c=>{const days=daysFor(c);return !c.arquivado_em&&days!==null&&days<0&&days>-10;}).length, active:base.filter(c=>{const days=daysFor(c);return !c.arquivado_em&&(days===null||days>7);}).length };
  }, [clients, subscriptions, companyId]);
  const clientPercent = (n:number) => clientStatusCounts.total ? (n/clientStatusCounts.total*100).toFixed(1).replace(".",",")+"%" : "0,0%";
  const pagedClients = useMemo(() => {
    const rows = [...filteredClients];
    if (clientSort === "name") rows.sort((a,b)=>a.nome.localeCompare(b.nome,"pt-BR"));
    else if (clientSort === "due") rows.sort((a,b)=>{
      const da=subscriptions.filter(s=>s.cliente_id===a.id).map(s=>s.data_vencimento).sort().at(-1)??"9999-12-31";
      const db=subscriptions.filter(s=>s.cliente_id===b.id).map(s=>s.data_vencimento).sort().at(-1)??"9999-12-31";
      return da.localeCompare(db);
    });
    const start=(clientPage-1)*clientPageSize;
    return rows.slice(start,start+clientPageSize);
  }, [filteredClients, subscriptions, clientPage, clientPageSize, clientSort]);
  const clientPageCount = Math.max(1,Math.ceil(filteredClients.length/clientPageSize));
  // Assinaturas de clientes arquivados não entram em nenhum indicador financeiro.
  const clientSubscriptions = subscriptions.filter((sub) => clients.some((client) => client.id === sub.cliente_id && client.empresa_id === companyId && !client.arquivado_em));
  const monthlyRegistered = clientSubscriptions.reduce((sum, sub) => sum + Number(sub.valor || 0) / (sub.periodicidade === "trimestral" ? 3 : sub.periodicidade === "semestral" ? 6 : sub.periodicidade === "anual" ? 12 : 1), 0);
  // Clientes que vencem nos próximos 7 dias ou já estão vencidos ficam em aberto.
  // Ao arquivar o cliente, ele sai tanto do aberto quanto do total recebido.
  // Ao renovar, a nova data de vencimento o devolve ao total recebido quando passar da janela de 7 dias.
  const todayForSummary = new Date(today() + "T12:00:00");
  const daysUntilClientDue = (sub: Subscription) => Math.ceil((new Date(sub.data_vencimento + "T12:00:00").getTime() - todayForSummary.getTime()) / 86400000);
  const isClientSubscriptionInOpenWindow = (sub: Subscription) => sub.status === "ativa" && daysUntilClientDue(sub) <= 7;
  const isClientSubscriptionInReceivedTotal = (sub: Subscription) => sub.status === "ativa" && daysUntilClientDue(sub) > 7 && (String(sub.cobranca_status) === "recebido" || String(sub.cobranca_status) === "pago") && !!sub.recebido_em;
  const clientOpen = clientSubscriptions.filter(isClientSubscriptionInOpenWindow).reduce((sum, sub) => sum + Number(sub.valor || 0), 0);
  const confirmedClientReceipts = clientSubscriptions.filter(isClientSubscriptionInReceivedTotal);
  const clientReceived = confirmedClientReceipts.filter(sub => {
    if (clientReceivedMode === "todos") return true;
    const [year, month] = (sub.recebido_em || "").slice(0,10).split("-");
    return year === clientReceivedYear && (clientReceivedMode === "anual" || month === clientReceivedMonth);
  }).reduce((sum, sub) => sum + Number(sub.valor || 0), 0);
  const dashboardChartMonths = Array.from({length:12},(_,i)=>{const month=String(i+1).padStart(2,"0");return {label:["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"][i],received:clientSubscriptions.filter(sub=>isClientSubscriptionInReceivedTotal(sub)&&(sub.recebido_em||"").slice(0,7)===`${clientReceivedYear}-${month}`).reduce((sum,sub)=>sum+Number(sub.valor||0),0),open:clientSubscriptions.filter(sub=>isClientSubscriptionInOpenWindow(sub)&&sub.data_vencimento.slice(0,7)===`${clientReceivedYear}-${month}`).reduce((sum,sub)=>sum+Number(sub.valor||0),0)};});
  const dashboardClientMonths = Array.from({length:12},(_,i)=>{const month=String(i+1).padStart(2,"0");const newClients=clients.filter(c=>c.empresa_id===companyId&&!c.arquivado_em&&(c.created_at||"").slice(0,7)===`${clientReceivedYear}-${month}`).length;const overdueClients=new Set(subscriptions.filter(sub=>sub.data_vencimento<today()&&sub.data_vencimento.slice(0,7)===`${clientReceivedYear}-${month}`&&clients.some(c=>c.id===sub.cliente_id&&c.empresa_id===companyId&&!c.arquivado_em)).map(sub=>sub.cliente_id)).size;return {label:["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"][i],newClients,overdueClients};});
  const dashboardClientChartMax=Math.max(1,...dashboardClientMonths.flatMap(m=>[m.newClients,m.overdueClients]));
  const dashboardPieReferenceDate = (() => {
    const year = Number(clientReceivedYear);
    const month = clientReceivedMode === "mensal" ? Number(clientReceivedMonth) : 12;
    const end = new Date(year, month, 0);
    const now = new Date();
    if (end > now) return today();
    return `${year}-${String(month).padStart(2,"0")}-${String(end.getDate()).padStart(2,"0")}`;
  })();
  const dashboardPieClients = clients.filter(client=>client.empresa_id===companyId&&!client.arquivado_em);
  // O número central acompanha o cartão "Total clientes cadastrados", inclusive arquivados.
  const dashboardPieNewClientIds = new Set(dashboardPieClients.filter(client=>{
    const created=(client.created_at||"").slice(0,10);
    const localCreated=created ? new Date(client.created_at as string).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}) : "";
    const selectedMonth=`${clientReceivedYear}-${clientReceivedMonth}`;
    // Os cadastros importados na carga inicial do sistema não são tratados como novos.
    const isInitialImport = localCreated < "2026-11-26";
    return !isInitialImport && localCreated.slice(0,7)===selectedMonth;
  }).map(client=>client.id));
  const dashboardPieClientStatus = dashboardPieClients.map(client=>{
    const clientSubs=subscriptions.filter(item=>item.cliente_id===client.id).sort((a,b)=>b.data_vencimento.localeCompare(a.data_vencimento));
    const sub=clientSubs[0];
    const days=sub?Math.ceil((new Date(sub.data_vencimento+"T12:00:00").getTime()-new Date(today()+"T12:00:00").getTime())/86400000):null;
    return {client,sub,days};
  });
  const dashboardActiveClientIds = new Set(dashboardPieClientStatus.filter(({client,sub,days})=>!dashboardPieNewClientIds.has(client.id)&&sub?.status==="ativa"&&days!==null&&days>=0).map(({client})=>client.id));
  const dashboardOverdueClientIds = new Set(dashboardPieClientStatus.filter(({client,sub,days})=>!dashboardPieNewClientIds.has(client.id)&&sub?.status==="ativa"&&days!==null&&days<0&&days>-10).map(({client})=>client.id));
  const liveCurrentMonthNewClients = dashboardPieClients.filter(client=>{
    const created=(client.created_at||"").slice(0,10);
    const localCreated=created?new Date(client.created_at as string).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}):"";
    return localCreated.slice(0,7)===today().slice(0,7)&&localCreated>="2026-11-26";
  }).length;
  const currentCalendarMonth = today().slice(0,7) + "-01";
  const selectedOverviewMonth = `${clientReceivedYear}-${clientReceivedMonth}-01`;
  const liveMonthlyClientSnapshot = {
    empresa_id: companyId,
    reference_month: currentCalendarMonth,
    total_clientes: clients.filter(client=>client.empresa_id===companyId).length,
    clientes_ativos: dashboardPieClientStatus.filter(({sub,days})=>sub?.status==="ativa"&&days!==null&&days>=0).length,
    clientes_vencidos: dashboardPieClientStatus.filter(({sub,days})=>sub?.status==="ativa"&&days!==null&&days<0&&days>-10).length,
    clientes_vencendo: clients.filter(client=>client.empresa_id===companyId&&!client.arquivado_em).filter(client=>{
      const sub=subscriptions.filter(item=>item.cliente_id===client.id).sort((a,b)=>b.data_vencimento.localeCompare(a.data_vencimento))[0];
      if(!sub||sub.status!=="ativa") return false;
      const days=Math.ceil((new Date(sub.data_vencimento+"T12:00:00").getTime()-new Date(today()+"T12:00:00").getTime())/86400000);
      return days>=0&&days<=7;
    }).length,
    clientes_novos: liveCurrentMonthNewClients,
    clientes_arquivados: clients.filter(client=>client.empresa_id===companyId&&!!client.arquivado_em).length
  };
  useEffect(() => {
    if(!user?.id||!companyId) return;
    let cancelled=false;
    const saveMonthlySnapshot=async()=>{
      const {data,error}=await supabase.from("historico_clientes_mensal").upsert({
        ...liveMonthlyClientSnapshot,
        owner_id:user.id,
        captured_at:new Date().toISOString()
      },{onConflict:"empresa_id,reference_month"}).select("empresa_id,reference_month,total_clientes,clientes_ativos,clientes_vencidos,clientes_vencendo,clientes_novos,clientes_arquivados,captured_at").single();
      if(!cancelled&&error) setError("Não foi possível salvar o histórico mensal de clientes: "+error.message);
      else if(!cancelled&&data) setMonthlyClientHistory(old=>[...old.filter(item=>!(item.empresa_id===data.empresa_id&&item.reference_month===data.reference_month)),data as MonthlyClientHistory]);
    };
    void saveMonthlySnapshot();
    return ()=>{cancelled=true;};
  },[user?.id,companyId,clients,subscriptions]);
  const selectedMonthlySnapshot = monthlyClientHistory
    .filter(item=>item.empresa_id===companyId&&item.reference_month<=selectedOverviewMonth)
    .sort((a,b)=>b.reference_month.localeCompare(a.reference_month))[0] || null;
  const selectedMonthHasExactSnapshot = monthlyClientHistory.some(item=>item.empresa_id===companyId&&item.reference_month===selectedOverviewMonth);
  const useLiveOverviewCounts = selectedOverviewMonth===currentCalendarMonth;
  const overviewTotalClients = useLiveOverviewCounts ? liveMonthlyClientSnapshot.total_clientes : selectedMonthlySnapshot?.total_clientes ?? 0;
  const overviewActiveClients = useLiveOverviewCounts ? liveMonthlyClientSnapshot.clientes_ativos : selectedMonthlySnapshot?.clientes_ativos ?? 0;
  const overviewOverdueClients = useLiveOverviewCounts ? liveMonthlyClientSnapshot.clientes_vencidos : selectedMonthlySnapshot?.clientes_vencidos ?? 0;
  const overviewNewClients = useLiveOverviewCounts ? liveMonthlyClientSnapshot.clientes_novos : selectedMonthlySnapshot?.clientes_novos ?? 0;
  const overviewCountsAvailable = useLiveOverviewCounts || selectedMonthHasExactSnapshot || !!selectedMonthlySnapshot;
  const dashboardPieTotal = overviewCountsAvailable ? overviewTotalClients : clients.filter(client=>client.empresa_id===companyId).length;
  const dashboardPieActiveCount = useLiveOverviewCounts?dashboardActiveClientIds.size:overviewActiveClients;
  const dashboardPieOverdueCount = useLiveOverviewCounts?dashboardOverdueClientIds.size:overviewOverdueClients;
  const dashboardPieNewCount = useLiveOverviewCounts?liveCurrentMonthNewClients:overviewNewClients;
  const dashboardPieCounted = dashboardPieActiveCount+dashboardPieOverdueCount+dashboardPieNewCount;
  const dashboardPieActivePct = dashboardPieCounted ? dashboardPieActiveCount/dashboardPieCounted*100 : 0;


  const dashboardPieOverduePct = dashboardPieCounted ? dashboardPieOverdueCount/dashboardPieCounted*100 : 0;
  const dashboardPieNewPct = dashboardPieCounted ? dashboardPieNewCount/dashboardPieCounted*100 : 0;
  // Âncoras posicionadas conforme o modelo visual: verde à esquerda/abaixo,
  // azul à direita/acima e vermelho no topo, sempre sobre o anel.
  const piePointAt = (percent:number, radius=86) => {
    const angle=(percent*3.6-90)*Math.PI/180;
    return {x:215+radius*Math.cos(angle),y:135+radius*Math.sin(angle)};
  };
  // O gradiente começa no topo: vermelho, azul e depois verde.
  // Cada seta ancora no meio angular da própria fatia, não em uma coordenada fixa.
  const pieOverduePoint=piePointAt(dashboardPieOverduePct/2);
  const pieNewPoint=piePointAt(dashboardPieOverduePct+dashboardPieNewPct/2);
  const pieActivePoint=piePointAt(dashboardPieOverduePct+dashboardPieNewPct+(100-dashboardPieOverduePct-dashboardPieNewPct)/2);
  const dashboardChartMax=Math.max(1,...dashboardChartMonths.flatMap(m=>[m.received,m.open]));
  const dashboardChartPoints=(key:"received"|"open")=>dashboardChartMonths.map((m,i)=>({value:m[key],x:66+i*64.9,y:230-(m[key]/dashboardChartMax)*175})).map((p,i)=>`${i===0?"M":"L"} ${p.x} ${p.y}`).join(" ");
  const currentReceiptYear = new Date().getFullYear();
  const clientReceiptYears = Array.from(new Set([...Array.from({length: 21}, (_, i) => String(currentReceiptYear + 10 - i)), ...confirmedClientReceipts.map(sub => (sub.recebido_em || "").slice(0,4)).filter(Boolean)])).sort((a,b)=>Number(b)-Number(a));
  const companyPayments = payments.filter((p) => p.empresa_id === companyId);
  const companyExpenses = expenses.filter((e) => e.empresa_id === companyId);
  const inDateRange = (date: string | null | undefined, from = appliedDateFrom, to = appliedDateTo) => !!date && date >= from && date <= to;
  const periodPayments = companyPayments.filter(p => p.status === "pago" && inDateRange(p.data_pagamento));
  const periodExpenses = companyExpenses.filter(e => e.status === "pago" && inDateRange(e.data_pagamento));
  const periodPendingPayments = companyPayments.filter(p => p.status !== "pago" && inDateRange(p.data_vencimento)).reduce((sum,p) => sum + Number(p.valor), 0);
  const periodPendingExpenses = companyExpenses.filter(e => e.status !== "pago" && inDateRange(e.data_vencimento)).reduce((sum,e) => sum + Number(e.valor), 0);
  const received = periodPayments.reduce((sum,p) => sum + Number(p.valor), 0);
  const spent = periodExpenses.reduce((sum,e) => sum + Number(e.valor), 0);
  const pendingPayments = periodPendingPayments;
  const pendingExpenses = periodPendingExpenses;
  const monthReceived = received;
  const monthSpent = spent;
  const monthBalance = monthReceived - monthSpent;
  // Pendências de qualquer data ficam visíveis até a baixa manual; concluídos respeitam o período selecionado.
  const periodPaymentsList = companyPayments.filter(p => p.status!=="pago" || inDateRange(p.data_pagamento || p.data_vencimento));
  const periodExpensesList = companyExpenses.filter(e => e.status!=="pago" || inDateRange(e.data_pagamento || e.data_vencimento));
  const financeEntries = [
    ...(financeFilter !== "despesas" ? periodPaymentsList.map(item => ({ ...item, entryType: "recebimento" as const })) : []),
    ...(financeFilter !== "recebimentos" ? periodExpensesList.map(item => ({ ...item, entryType: "despesa" as const })) : [])
  ].sort((a,b) => {
    // 1) Compromissos futuros pendentes ficam fixos no topo.
    // 2) Pendências do dia/atrasadas ou sem data vêm logo abaixo.
    // 3) Recebidos/pagos ficam no histórico, depois das pendências.
    const aPending=a.status!=="pago", bPending=b.status!=="pago";
    const todayDate=today();
    const aFuture=aPending&&!!a.data_vencimento&&a.data_vencimento>todayDate;
    const bFuture=bPending&&!!b.data_vencimento&&b.data_vencimento>todayDate;
    if(aFuture!==bFuture) return aFuture?-1:1;
    if(aFuture&&bFuture) return (a.data_vencimento||"9999-12-31").localeCompare(b.data_vencimento||"9999-12-31") || (a.created_at||"").localeCompare(b.created_at||"");
    if(aPending!==bPending) return aPending?-1:1;
    if(aPending&&bPending) return (a.data_vencimento||"0000-00-00").localeCompare(b.data_vencimento||"0000-00-00") || (a.created_at||"").localeCompare(b.created_at||"");
    return (b.data_pagamento || b.created_at?.slice(0,10) || b.data_vencimento || "").localeCompare(a.data_pagamento || a.created_at?.slice(0,10) || a.data_vencimento || "") || (b.created_at || "").localeCompare(a.created_at || "");
  });
  const pendingFinanceEntries=financeEntries.filter(entry=>entry.status!=="pago");
  const completedFinanceEntries=financeEntries.filter(entry=>entry.status==="pago");
  // Todos os pendentes permanecem visíveis no topo; a paginação inicial limita apenas o histórico concluído.
  const visibleFinanceEntries = showAllFinanceEntries ? financeEntries : [...pendingFinanceEntries,...completedFinanceEntries.slice(0,Math.max(0,10-pendingFinanceEntries.length))];
  // Exibe somente os próximos 7 vencimentos de clientes não arquivados.
  const upcoming = subscriptions.filter((s) => clients.some((c) => c.id === s.cliente_id && c.empresa_id === companyId && !c.arquivado_em) && s.status === "ativa").sort((a,b) => a.data_vencimento.localeCompare(b.data_vencimento)).slice(0, 7);

  if (loading) return <main className="min-h-screen grid place-items-center text-slate-400">Carregando VisionTV Gestor...</main>;
  if (recoveryMode) return (
    <main className="min-h-screen flex items-center justify-center p-5">
      <section className="w-full max-w-md rounded-3xl border border-line bg-panel p-8 shadow-2xl">
        <div className="mb-6 flex justify-center"><img src={VISIONTV_LOGO} alt="VisionTV" className="h-32 w-full max-w-xs object-contain" /></div><div className="mb-6 text-center"><h1 className="text-2xl font-bold">VisionTV Gestor</h1><p className="text-sm text-muted">Redefinição de senha</p></div>
        <h2 className="mb-2 text-xl font-semibold">Crie uma nova senha</h2>
        <form onSubmit={updatePassword} className="space-y-4">
          <label className="block text-sm text-slate-300">Nova senha<input value={newPassword} onChange={(e)=>setNewPassword(e.target.value)} type="password" minLength={8} required autoComplete="new-password" className="mt-2 w-full rounded-xl border border-line bg-ink px-4 py-3"/></label>
          <label className="block text-sm text-slate-300">Confirme a nova senha<input value={confirmPassword} onChange={(e)=>setConfirmPassword(e.target.value)} type="password" minLength={8} required autoComplete="new-password" className="mt-2 w-full rounded-xl border border-line bg-ink px-4 py-3"/></label>
          {error && <p className="rounded-xl bg-rose-950/60 p-3 text-sm text-rose-300">{error}</p>}
          {notice && <p className="rounded-xl bg-emerald-950/50 p-3 text-sm text-emerald-300">{notice}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-[#ed1c35] px-4 py-3 font-semibold disabled:opacity-60">{busy ? "Salvando..." : "Salvar nova senha"}</button>
        </form>
      </section>
    </main>
  );
  if (!user) return (
    <main className="min-h-screen flex items-center justify-center p-5">
      <section className="w-full max-w-md rounded-3xl border border-line bg-panel p-8 shadow-2xl">
        <div className="mb-8"><img src={VISIONTV_LOGO} alt="VisionTV" className="mx-auto h-36 w-full max-w-sm object-contain" /><p className="mt-2 text-center text-sm text-muted">Gestão em um só lugar</p></div>
        <h2 className="mb-2 text-xl font-semibold">Acessar sua conta</h2><p className="mb-6 text-sm text-muted">Entre com sua conta cadastrada.</p>
        <form onSubmit={signIn} className="space-y-4">
          <label className="block text-sm text-slate-300">E-mail<input value={email} onChange={(e)=>setEmail(e.target.value)} type="email" required className="mt-2 w-full rounded-xl border border-line bg-ink px-4 py-3"/></label>
          <label className="block text-sm text-slate-300">Senha<input value={password} onChange={(e)=>setPassword(e.target.value)} type="password" required className="mt-2 w-full rounded-xl border border-line bg-ink px-4 py-3"/></label>
          {error && <p className="rounded-xl bg-rose-950/60 p-3 text-sm text-rose-300">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-[#ed1c35] px-4 py-3 font-semibold disabled:opacity-60">{busy ? "Entrando..." : "Entrar"}</button>
        </form>
        <p className="mt-6 text-xs leading-5 text-muted">Acesso privado. Não compartilhe sua senha ou chaves privadas.</p>
      </section>
    </main>
  );

  const nav = [{ id: "inicio" as const, label: "Visão geral", icon: LayoutDashboard }, { id: "clientes" as const, label: "Clientes", icon: Users }, { id: "financeiro" as const, label: "Financeiro", icon: Wallet }];
  const inputClass = "w-full rounded-xl border border-line bg-ink px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-[#ed1c35]";
  const field = (label: string, control: React.ReactNode) => <label className="block space-y-1.5 text-sm text-slate-300">{label}{control}</label>;

  return (
    <main className="min-h-screen md:flex">
      <aside className={`${menuOpen ? "flex" : "hidden"} fixed inset-y-0 left-0 z-30 h-dvh w-[min(82vw,16rem)] max-w-full flex-col overflow-y-auto overscroll-contain border-r border-[#35151a] bg-[#080808] p-4 sm:p-5 md:flex md:h-screen md:w-64 md:overflow-y-auto`}>
        <div className="mb-7 shrink-0 md:mb-10"><img src={VISIONTV_LOGO} alt="VisionTV" className="h-24 w-full object-contain sm:h-28 md:h-32" /><p className="-mt-4 text-center text-xs font-semibold uppercase tracking-widest"><span className="text-white">VisionTV</span>{" "}<span className="text-[#ed1c35]">GESTOR</span></p></div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-500">Menu principal</p>
        <nav className="shrink-0 space-y-2 text-sm">{nav.map(({id,label,icon:Icon})=><button key={id} onClick={()=>{setTab(id);setRefreshSelected(false);setMenuOpen(false);setSearch("");}} className={`flex w-full items-center gap-3 rounded-xl border-l-2 px-4 py-3 text-left transition-colors ${tab===id ? "border-[#f10d24] bg-[#321014] text-white" : "border-transparent text-slate-400 hover:bg-[#171717] hover:text-white"}`}><Icon size={18}/>{label}</button>)}<button type="button" onClick={()=>void refreshData()} disabled={busy || loading || refreshing} aria-live="polite" className={`mt-2 flex w-full items-center gap-3 rounded-xl border-l-2 px-4 py-3 text-left text-sm font-semibold transition-colors disabled:opacity-70 ${refreshSelected ? "border-[#f10d24] bg-[#321014] text-white" : "border-transparent text-slate-400 hover:bg-[#171717] hover:text-white"}`}><RefreshCw size={18} className={refreshing ? "animate-spin text-rose-300" : ""}/>{refreshing ? "Atualizando..." : "Atualizar dados"}</button></nav>
        <div className="mt-auto flex shrink-0 flex-col gap-3 pt-8 md:pt-0"><div className="truncate text-xs text-slate-400">{user.email}</div><button onClick={signOut} className="flex w-full items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm text-slate-300 hover:bg-[#171717]"><LogOut size={16}/> Sair</button><div className="border-t border-line pt-3 text-xs text-muted">Acesso privado • VisionTV Gestor</div></div>
      </aside>
      <section className="min-w-0 flex-1 md:ml-64">
        
        <div className="space-y-6 p-4 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">{tab==="financeiro" ? <div className="flex items-center gap-4 py-1"><span className="h-14 w-1.5 rounded-full bg-[#ed1c35]"/><div><h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Lançamentos Financeiros</h2><p className="mt-1 text-sm text-slate-300 sm:text-base">Entradas e saídas da sua empresa</p></div></div> : <><h2 className="text-2xl font-bold">{tab==="inicio"?"Visão geral":"Gestão de clientes"}</h2><p className="mt-1 text-sm text-muted">Dados sincronizados com sua conta na nuvem.</p></>}</div>
            <div className="ml-auto flex flex-col items-end gap-2">
              {tab==="financeiro" && <div className="order-2 flex flex-wrap items-end justify-end gap-2 rounded-2xl border border-[#38577e] bg-[#101c2e] p-3 shadow-inner shadow-black/20"><label className="flex flex-col gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Data inicial<input aria-label="Data inicial do financeiro" type="date" value={dateFrom} max={dateTo || undefined} onChange={e=>setDateFrom(e.target.value)} className="h-9 rounded-lg border border-[#405675] bg-[#172943] px-2 text-xs font-semibold text-white outline-none focus:border-rose-500"/></label><label className="flex flex-col gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Data final<input aria-label="Data final do financeiro" type="date" value={dateTo} min={dateFrom || undefined} onChange={e=>setDateTo(e.target.value)} className="h-9 rounded-lg border border-[#405675] bg-[#172943] px-2 text-xs font-semibold text-white outline-none focus:border-rose-500"/></label><button type="button" onClick={()=>{if(dateFrom && dateTo && dateFrom<=dateTo){setPeriodManual(true);setAppliedDateFrom(dateFrom);setAppliedDateTo(dateTo);}}} className="h-9 rounded-lg bg-gradient-to-r from-[#ed1c35] to-[#c9152b] px-4 text-xs font-bold text-white shadow-lg shadow-rose-950/30 hover:brightness-110">Filtrar</button><button type="button" onClick={()=>{const from=currentMonthStart(),to=currentMonthEnd();setPeriodManual(false);setDateFrom(from);setDateTo(to);setAppliedDateFrom(from);setAppliedDateTo(to);}} className="h-9 rounded-lg border border-[#405675] bg-[#172943] px-3 text-xs font-bold text-slate-200 hover:bg-[#203a59]">Este mês</button></div>}
              <div className="order-1 flex flex-col items-end gap-2">
                <div className="relative">
                  <button type="button" onClick={()=>setShowCompanyMenu(v=>!v)} className="group inline-flex min-h-12 max-w-[min(22rem,80vw)] items-center gap-3 rounded-2xl border border-rose-500/70 bg-gradient-to-r from-[#ed1c35] via-[#c8142c] to-[#8f0b1b] px-4 py-2.5 text-left text-sm font-bold text-white shadow-lg shadow-rose-950/40 transition hover:-translate-y-0.5 hover:brightness-110">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-white/20 bg-black/15"><Building2 size={19}/></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-base font-extrabold tracking-tight">{companies.find(c=>c.id===companyId)?.nome || "Selecionar empresa"}</span></span>
                    <span className={`text-lg transition-transform ${showCompanyMenu?"rotate-180":""}`}>⌄</span>
                  </button>
                  {showCompanyMenu && <div className="absolute right-0 z-40 mt-3 w-[min(24rem,88vw)] overflow-hidden rounded-[1.5rem] border-2 border-rose-500 bg-[#080a10] shadow-[0_0_0_1px_rgba(255,35,55,.25),0_0_35px_rgba(237,28,53,.45)] ring-1 ring-white/10">
                    <div className="relative overflow-hidden border-b border-white/10 bg-gradient-to-br from-[#4b1019] via-[#210b12] to-[#101018] px-4 py-3 shadow-[inset_0_-14px_24px_rgba(237,28,53,.16)]">
                      <div className="absolute -right-8 -top-10 size-28 rounded-full bg-rose-600/20 blur-2xl"/>
                      <div className="relative flex items-center gap-3">
                        <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-rose-400/30 bg-rose-500/15 text-rose-200"><Building2 size={24}/></span>
                        <div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-rose-200/80">Empresa selecionada</p><p className="mt-1 truncate text-base font-bold text-white">{companies.find(c=>c.id===companyId)?.nome || "Nenhuma empresa"}</p></div>
                        <span className="grid size-8 place-items-center rounded-full bg-emerald-500/15 text-emerald-300">✓</span>
                      </div>
                    </div>
                    <div className="space-y-1 p-2">
                      <p className="px-2 pb-1 pt-1 text-[9px] font-bold uppercase tracking-[.18em] text-slate-500">Gerenciar empresa</p>
                      <button type="button" onClick={()=>{setEditingCompanyId(null);setCompanyName("");setShowCompanyForm(true);setShowCompanyMenu(false);}} className="flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-gradient-to-r from-[#17171c] to-[#0d0e13] px-2.5 py-2.5 text-left text-sm font-semibold text-slate-100 transition hover:border-rose-500/40 hover:bg-rose-500/10"><span className="grid size-9 place-items-center rounded-lg bg-rose-500/15 text-rose-300"><Plus size={18}/></span><span className="flex-1">Cadastrar empresa</span><span className="text-slate-500">›</span></button>
                      <button type="button" onClick={openCompanyEditor} className="flex w-full items-center gap-3 rounded-xl border border-white/5 bg-white/[.035] px-3 py-3 text-left text-sm font-semibold text-slate-100 transition hover:border-sky-500/40 hover:bg-sky-500/10"><span className="grid size-9 place-items-center rounded-lg bg-sky-500/15 text-sky-300"><Pencil size={18}/></span><span className="flex-1">Editar empresa</span><span className="text-slate-500">›</span></button>
                    </div>
                    <div className="border-y border-white/10 px-3 py-2">
                      <p className="mb-2 text-[9px] font-bold uppercase tracking-[.18em] text-slate-500">Trocar empresa</p>
                      <div className="max-h-24 space-y-1 overflow-y-auto">{companies.map(c=><button key={c.id} type="button" onClick={()=>{setCompanyId(c.id);setShowCompanyMenu(false);}} className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition ${c.id===companyId?"bg-rose-500/15 text-rose-200":"text-slate-300 hover:bg-white/5"}`}><span className="truncate">{c.nome}</span>{c.id===companyId?<span className="text-emerald-300">✓</span>:<span className="text-slate-600">›</span>}</button>)}</div>
                    </div>
                    <div className="p-2"><button type="button" disabled={!companyId || busy} onClick={deleteCompany} className="flex w-full items-center gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[.07] px-2.5 py-2.5 text-left text-sm font-bold text-rose-400 transition hover:border-rose-500/50 hover:bg-rose-500/15 disabled:opacity-40"><span className="grid size-9 place-items-center rounded-lg bg-rose-500/15"><Trash2 size={18}/></span><span className="flex-1">Excluir empresa</span><span>›</span></button></div>
                  </div>}
                </div>
                {tab==="inicio" && <div className="flex max-w-full flex-wrap items-center justify-end gap-2 rounded-xl border border-[#26364d] bg-[#0d1727] p-1.5"><div className="grid grid-cols-3 gap-1 rounded-lg bg-black/30 p-1"><button type="button" onClick={()=>setClientReceivedMode("mensal")} className={`rounded-md px-3 py-2 text-xs font-semibold ${clientReceivedMode==="mensal"?"bg-[#ed1c35] text-white":"text-slate-300"}`}>Mensal</button><button type="button" onClick={()=>setClientReceivedMode("anual")} className={`rounded-md px-3 py-2 text-xs font-semibold ${clientReceivedMode==="anual"?"bg-[#ed1c35] text-white":"text-slate-300"}`}>Anual</button><button type="button" onClick={()=>setClientReceivedMode("todos")} className={`rounded-md px-3 py-2 text-xs font-semibold ${clientReceivedMode==="todos"?"bg-[#ed1c35] text-white":"text-slate-300"}`}>Todos</button></div>{clientReceivedMode!=="todos"&&<div className="flex gap-2">{clientReceivedMode==="mensal"&&<select aria-label="Mês do recebimento" value={clientReceivedMonth} onChange={e=>{setOverviewPeriodManual(true);setClientReceivedMonth(e.target.value)}} className="max-w-36 rounded-lg border border-white/10 bg-[#101c2e] px-3 py-2 text-xs text-slate-200">{["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"].map((m,i)=><option key={i} value={String(i+1).padStart(2,"0")}>{m}</option>)}</select>}<select aria-label="Ano do recebimento" value={clientReceivedYear} onChange={e=>{setOverviewPeriodManual(true);setClientReceivedYear(e.target.value)}} className="rounded-lg border border-white/10 bg-[#101c2e] px-3 py-2 text-xs text-slate-200">{clientReceiptYears.map(y=><option key={y} value={y}>{y}</option>)}</select></div>}</div>}
              </div>
            </div>
          </div>
          {error && <div className="rounded-xl border border-rose-700/50 bg-rose-950/40 p-3 text-sm text-rose-200">{error}</div>}
          {notice && <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/30 p-3 text-sm text-emerald-200">{notice}</div>}
          {!companies.length && <div className="rounded-2xl border border-amber-700/40 bg-amber-950/20 p-5"><h3 className="font-semibold text-amber-200">Cadastre sua primeira empresa</h3><p className="mt-1 text-sm text-slate-300">Os clientes e lançamentos ficam vinculados à empresa selecionada.</p><button onClick={()=>setShowCompanyForm(true)} className="mt-3 rounded-xl bg-[#ed1c35] px-4 py-2 text-sm font-semibold"><Plus size={16} className="mr-1 inline"/> Cadastrar empresa</button></div>}
          {tab==="inicio" && <>

            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-5">
              <article className="rounded-2xl border border-sky-500/50 bg-gradient-to-br from-[#073c70] to-[#101a2c] p-5 min-h-[126px] shadow-lg shadow-sky-950/20"><div className="flex items-center gap-3"><CreditCard className="text-sky-200" size={22}/><div className="min-w-0"><p className="text-sm font-semibold text-sky-100">Valor total recebido</p><p className="mt-2 text-2xl font-extrabold text-white">{money(clientReceived)}</p></div></div></article>
              <article className="rounded-2xl border border-amber-500/50 bg-gradient-to-br from-[#4a2b08] to-[#1c1720] p-5 min-h-[126px] shadow-lg shadow-amber-950/20"><div className="flex items-center gap-3"><Users className="text-amber-200" size={28}/><div className="min-w-0"><p className="text-sm font-semibold text-amber-100">Resumo dos clientes</p><p className="mt-1 text-sm text-amber-100/90">Valor em aberto</p><p className="text-2xl font-extrabold text-amber-300">{money(clientOpen)}</p></div></div></article>
              <article className="rounded-2xl border border-slate-500/70 bg-gradient-to-br from-slate-800/80 to-slate-950 p-5 min-h-[126px] shadow-lg shadow-slate-950/30"><div className="flex items-center gap-3"><Users className="text-slate-200" size={28}/><div><p className="text-sm font-semibold text-slate-200">Total clientes cadastrados</p><p className="mt-2 text-2xl font-extrabold text-white">{overviewCountsAvailable?overviewTotalClients:clients.filter(c=>c.empresa_id===companyId).length}</p></div></div></article>
              <article className="rounded-2xl border border-emerald-500/50 bg-gradient-to-br from-[#064c46] to-[#0c1b25] p-5 min-h-[126px] shadow-lg shadow-emerald-950/20"><div className="flex items-center gap-3"><Activity className="text-emerald-200" size={28}/><div><p className="text-sm font-semibold text-emerald-100">Clientes ativos</p><p className="mt-2 text-2xl font-extrabold text-white">{overviewCountsAvailable?overviewActiveClients:clientSubscriptions.filter(sub=>sub.data_vencimento>=today() && sub.status==="ativa").length}</p></div></div></article>
              <article className="rounded-2xl border border-rose-500/50 bg-gradient-to-br from-[#541323] to-[#17121d] p-5 min-h-[126px] shadow-lg shadow-rose-950/20"><div className="flex items-center gap-3"><CalendarDays className="text-rose-200" size={28}/><div><p className="text-sm font-semibold text-rose-100">Clientes vencidos</p><p className="mt-2 text-2xl font-extrabold text-white">{overviewCountsAvailable?overviewOverdueClients:clientSubscriptions.filter(sub=>sub.data_vencimento<today()).length}</p></div></div></article>
            </div>

            <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
              <article className="rounded-2xl border border-[#344052] bg-gradient-to-br from-[#111b29] to-[#080e17] p-5 shadow-xl shadow-black/20">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-bold text-white">Total recebido x Valor em aberto</h3><p className="text-xs text-slate-400">Resumo financeiro dos clientes por mês</p></div><div className="flex flex-wrap gap-3 text-xs"><span className="flex items-center gap-1.5 text-slate-300"><i className="h-2 w-2 rounded-full bg-emerald-400"/>Total recebido</span><span className="flex items-center gap-1.5 text-slate-300"><i className="h-2 w-2 rounded-full bg-yellow-400"/>Resumo dos clientes — valor em aberto</span></div></div>
                <div className="overflow-hidden"><svg viewBox="0 0 820 300" role="img" aria-label={`Gráfico mensal de total recebido e valor em aberto em ${clientReceivedYear}`} className="h-auto w-full">{[55,105,155,205].map((y,i)=><g key={y}><line x1="66" x2="780" y1={y} y2={y} stroke="#64748b" strokeOpacity=".28" strokeDasharray="4 6"/><text x="56" y={y+4} fill="#94a3b8" fontSize="11" textAnchor="end">{money(dashboardChartMax*(1-i/4))}</text></g>)}<line x1="66" x2="780" y1="230" y2="230" stroke="#64748b" strokeOpacity=".55"/>{dashboardChartMonths.map((m,i)=>{const x=76+i*59.5;const rh=(m.received/dashboardChartMax)*175;const sh=(m.open/dashboardChartMax)*175;return <g key={m.label}><rect x={x} y={230-rh} width="17" height={rh} rx="4" fill="#34d399"><title>{`${m.label}: total recebido ${money(m.received)}`}</title></rect><rect x={x+20} y={230-sh} width="17" height={sh} rx="4" fill="#facc15"><title>{`${m.label}: valor em aberto ${money(m.open)}`}</title></rect><text x={x+18} y="254" fill="#cbd5e1" fontSize="12" textAnchor="middle">{m.label}</text></g>})}</svg><div className="mt-2 flex justify-between gap-3 text-xs text-slate-400"><span>Valores das assinaturas em {clientReceivedYear}</span><span>Em aberto: vencimento hoje ou nos próximos 7 dias</span></div></div>
                <div className="my-5 border-t border-white/10"/>
                <div className="mb-4"><h3 className="font-bold text-white">Resumo dos clientes</h3><p className="text-xs text-slate-400">Situação dos clientes no período selecionado.</p>{!useLiveOverviewCounts&&<p className="mt-1 text-xs text-sky-300">{selectedMonthHasExactSnapshot?"Histórico mensal salvo.":selectedMonthlySnapshot?"Sem fechamento próprio neste mês; exibindo o último histórico disponível.":"Sem histórico salvo para este mês. O registro começa a partir de dezembro de 2026."}</p>}</div>
                <div className="flex flex-col items-center justify-center gap-6 lg:flex-row lg:justify-around">
                  <div className="flex w-full items-center justify-center"><div className="relative h-[270px] w-full max-w-[430px]"><div className="absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full" role="img" aria-label={`Distribuição: ${dashboardPieActiveCount} ativos, ${dashboardPieNewCount} novos e ${dashboardPieOverdueCount} vencidos`} style={{background:`conic-gradient(#f43f5e 0% ${dashboardPieOverduePct}%, #0ea5e9 ${dashboardPieOverduePct}% ${dashboardPieOverduePct+dashboardPieNewPct}%, #00e676 ${dashboardPieOverduePct+dashboardPieNewPct}% 100%)`}}><div className="absolute inset-[18%] grid place-items-center rounded-full bg-[#050b14]"><div className="text-center"><p className="text-xs text-slate-300">Total</p><p className="text-3xl font-extrabold text-white">{dashboardPieTotal}</p></div></div></div><svg viewBox="0 0 430 270" className="absolute inset-0 h-full w-full" aria-hidden="true">{dashboardPieActiveCount>0&&<><path d={`M ${pieActivePoint.x} ${pieActivePoint.y} L 82 135 L 20 135`} fill="none" stroke="#00e676" strokeWidth="1.8"/><circle cx={pieActivePoint.x} cy={pieActivePoint.y} r="3" fill="#00e676"/></>}{dashboardPieNewCount>0&&<><path d={`M ${pieNewPoint.x} ${pieNewPoint.y} L 348 135 L 410 135`} fill="none" stroke="#0ea5e9" strokeWidth="1.8"/><circle cx={pieNewPoint.x} cy={pieNewPoint.y} r="3" fill="#0ea5e9"/></>}{dashboardPieOverdueCount>0&&<><path d={`M ${pieOverduePoint.x} ${pieOverduePoint.y} L 250 25 L 305 25`} fill="none" stroke="#f43f5e" strokeWidth="1.8"/><circle cx={pieOverduePoint.x} cy={pieOverduePoint.y} r="3" fill="#f43f5e"/></>}</svg><div className="absolute left-0 top-[112px] text-left"><p className="text-lg font-extrabold text-emerald-300">{dashboardPieActivePct.toFixed(1).replace(".",",")}%</p><p className="text-xs text-slate-200">Ativos ({dashboardPieActiveCount})</p></div>{dashboardPieNewCount>0&&<div className="absolute right-0 top-[112px] text-right"><p className="text-lg font-extrabold text-sky-300">{dashboardPieNewPct.toFixed(1).replace(".",",")}%</p><p className="text-xs text-slate-200">Novos ({dashboardPieNewCount})</p></div>}{dashboardPieOverdueCount>0&&<div className="absolute left-[70%] top-0 -translate-x-1/2 text-center"><p className="text-lg font-extrabold text-rose-300">{dashboardPieOverduePct.toFixed(1).replace(".",",")}%</p><p className="text-xs text-slate-200">Vencidos ({dashboardPieOverdueCount})</p></div>}</div></div>
                  <div className="grid w-full max-w-sm gap-3">
                    <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3"><span className="flex items-center gap-2 text-sm font-semibold text-emerald-200"><i className="h-3 w-3 rounded-full bg-emerald-400"/>Clientes ativos</span><strong className="text-xl text-white">{dashboardPieActiveCount}<span className="ml-2 text-xs text-emerald-200/80">{dashboardPieActivePct.toFixed(1).replace(".",",")}%</span></strong></div>
                    {dashboardPieNewCount>0&&<div className="flex items-center justify-between rounded-xl border border-sky-500/40 bg-sky-500/10 p-3"><span className="flex items-center gap-2 text-sm font-semibold text-sky-200"><i className="h-3 w-3 rounded-full bg-sky-400"/>Novos clientes (no mês)</span><strong className="text-xl text-white">{dashboardPieNewCount}<span className="ml-2 text-xs text-sky-200/80">{dashboardPieNewPct.toFixed(1).replace(".",",")}%</span></strong></div>}
                    {dashboardPieOverdueCount>0&&<div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 p-3"><span className="flex items-center gap-2 text-sm font-semibold text-rose-200"><i className="h-3 w-3 rounded-full bg-rose-400"/>Clientes vencidos</span><strong className="text-xl text-white">{dashboardPieOverdueCount}<span className="ml-2 text-xs text-rose-200/80">{dashboardPieOverduePct.toFixed(1).replace(".",",")}%</span></strong></div>}
                  </div>
                </div>
              </article>
              <article className="rounded-2xl border border-[#344052] bg-gradient-to-br from-[#111b29] to-[#080e17] p-5 shadow-xl shadow-black/20 min-h-[340px]"><div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4"><div className="flex items-center gap-3"><span className="rounded-xl border border-rose-400/20 bg-rose-500/10 p-3"><CalendarDays className="text-rose-300" size={22}/></span><div><h3 className="font-bold text-white">Próximos vencimentos</h3><p className="text-xs text-slate-400">Acompanhe as próximas renovações</p></div></div><span className="rounded-full border border-rose-400/20 bg-rose-500/10 px-3 py-1 text-xs font-bold text-rose-200">{upcoming.length} de 7 próximos</span></div>{upcoming.length?<div className="mt-2 space-y-2">{upcoming.map(s=><div key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#172943]/55 px-3 py-3 transition hover:border-rose-400/30 hover:bg-[#203a59]/45"><div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#263b57] text-sm font-bold text-slate-200"><Users size={17}/></span><div className="min-w-0"><p className="truncate font-semibold text-slate-100">{clients.find(c=>c.id===s.cliente_id)?.nome??"Cliente"}</p><p className="truncate text-xs text-slate-400">{s.nome_plano} · {money(s.valor)}</p></div></div><div className="shrink-0 text-right"><p className="text-xs font-bold text-rose-200">{new Date(s.data_vencimento+"T12:00:00").toLocaleDateString("pt-BR")}</p><p className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">{s.data_vencimento<today()?"Vencido":s.data_vencimento===today()?"Vence hoje":"A vencer"}</p></div></div>)}</div>:<div className="mt-6 rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-8 text-center"><CalendarDays className="mx-auto mb-2 text-slate-500" size={26}/><p className="text-sm font-medium text-slate-300">Nenhum vencimento próximo</p><p className="mt-1 text-xs text-slate-500">As próximas renovações aparecerão aqui.</p></div>}</article>
            </div>
          </>}
          {tab==="clientes" && <>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
                <button type="button" aria-pressed={statusFilter==="todos"} onClick={()=>{setStatusFilter("todos");setClientPage(1)}} className={`min-h-[142px] rounded-2xl border-2 p-5 text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-300 ${statusFilter==="todos"?"border-blue-300 bg-gradient-to-br from-blue-700 to-blue-950 shadow-[0_0_24px_rgba(37,99,235,0.75)] scale-[1.015]":"border-blue-500/60 bg-gradient-to-br from-blue-950/90 to-slate-950 hover:border-blue-400 hover:shadow-[0_0_14px_rgba(37,99,235,0.35)]"}`}><div className="flex items-center gap-3"><Users className={statusFilter==="todos"?"text-blue-100":"text-blue-300"} size={30}/><div><p className="text-sm font-semibold text-slate-100">Total de Clientes</p><p className="mt-1 text-3xl font-extrabold text-white">{clientStatusCounts.total}</p><p className={`mt-1 text-xs font-bold ${statusFilter==="todos"?"text-blue-200":"text-blue-300"}`}>Todos</p></div></div></button>
                <button type="button" aria-pressed={statusFilter==="ativo"} onClick={()=>{setStatusFilter("ativo");setClientPage(1)}} className={`min-h-[142px] rounded-2xl border-2 p-5 text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-300 ${statusFilter==="ativo"?"border-emerald-300 bg-gradient-to-br from-emerald-600 to-emerald-950 shadow-[0_0_24px_rgba(16,185,129,0.72)] scale-[1.015]":"border-emerald-500/60 bg-gradient-to-br from-emerald-950/80 to-slate-950 hover:border-emerald-400 hover:shadow-[0_0_14px_rgba(16,185,129,0.32)]"}`}><div className="flex items-center gap-3"><CheckCircle2 className="text-emerald-200" size={30}/><div><p className="text-sm font-semibold text-slate-100">Em Dia</p><p className="mt-1 flex items-baseline gap-3 text-3xl font-extrabold text-white">{clientStatusCounts.active}<span className="text-xs font-semibold text-emerald-200">{clientPercent(clientStatusCounts.active)}</span></p></div></div></button>
                <button type="button" aria-pressed={statusFilter==="proximo"} onClick={()=>{setStatusFilter("proximo");setClientPage(1)}} className={`min-h-[142px] rounded-2xl border-2 p-5 text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-amber-300 ${statusFilter==="proximo"?"border-amber-200 bg-gradient-to-br from-amber-500 to-amber-950 shadow-[0_0_24px_rgba(245,158,11,0.75)] scale-[1.015]":"border-amber-400/60 bg-gradient-to-br from-amber-950/80 to-slate-950 hover:border-amber-300 hover:shadow-[0_0_14px_rgba(245,158,11,0.32)]"}`}><div className="flex items-center gap-3"><CalendarDays className="text-amber-200" size={30}/><div><p className="text-sm font-semibold text-slate-100">Vencendo (7 dias)</p><p className="mt-1 flex items-baseline gap-3 text-3xl font-extrabold text-white">{String(clientStatusCounts.due).padStart(2,"0")}<span className="text-xs font-semibold text-amber-200">{clientPercent(clientStatusCounts.due)}</span></p></div></div></button>
                <button type="button" aria-pressed={statusFilter==="vencido"} onClick={()=>{setStatusFilter("vencido");setClientPage(1)}} className={`min-h-[142px] rounded-2xl border-2 p-5 text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-rose-300 ${statusFilter==="vencido"?"border-rose-200 bg-gradient-to-br from-rose-600 to-rose-950 shadow-[0_0_24px_rgba(244,63,94,0.75)] scale-[1.015]":"border-rose-500/60 bg-gradient-to-br from-rose-950/80 to-slate-950 hover:border-rose-400 hover:shadow-[0_0_14px_rgba(244,63,94,0.32)]"}`}><div className="flex items-center gap-3"><AlertTriangle className="text-rose-200" size={30}/><div><p className="text-sm font-semibold text-slate-100">Vencidos</p><p className="mt-1 flex items-baseline gap-3 text-3xl font-extrabold text-white">{clientStatusCounts.overdue}<span className="text-xs font-semibold text-rose-200">{clientPercent(clientStatusCounts.overdue)}</span></p></div></div></button>
                <button type="button" aria-pressed={statusFilter==="arquivado"} onClick={()=>{setStatusFilter("arquivado");setClientPage(1)}} className={`min-h-[142px] rounded-2xl border-2 p-5 text-left transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-slate-300 ${statusFilter==="arquivado"?"border-slate-200 bg-gradient-to-br from-slate-500 to-slate-950 shadow-[0_0_24px_rgba(148,163,184,0.62)] scale-[1.015]":"border-slate-500/70 bg-gradient-to-br from-slate-800/80 to-slate-950 hover:border-slate-300 hover:shadow-[0_0_14px_rgba(148,163,184,0.28)]"}`}><div className="flex items-center gap-3"><Archive className="text-slate-100" size={30}/><div><p className="text-sm font-semibold text-slate-100">Arquivados</p><p className="mt-1 text-3xl font-extrabold text-white">{String(clientStatusCounts.archived).padStart(2,"0")}</p></div></div></button>
              </div>
              <div className="flex flex-col gap-2 xl:flex-row">
                <div className="relative min-w-0 flex-1"><Search size={18} className="absolute left-3 top-3.5 text-slate-400"/><input value={search} onChange={e=>{setSearch(e.target.value);setClientPage(1)}} placeholder="Buscar por cliente, plano, servidor ou aplicativo..." className={inputClass+" rounded-xl border-[#344b68] bg-[#091525]/90 py-3 pl-10"}/></div>
                <select value={clientSort} onChange={e=>setClientSort(e.target.value)} className={inputClass+" xl:w-52"}><option value="due">Prioridade (Vencimento)</option><option value="name">Ordem alfabética</option></select>
                <button onClick={()=>{setEditingClient(null);setClientForm({nome:"",indicacao:"",mac:"",servidor:"",aplicativo:"",valor_aplicativo:"",chave:"",tv:"",observacoes:"",app_vencimento:"",app_vencimento2:"",status:"ativo",plano:"",telas:"1",valor:"",periodicidade:"mensal",vencimento:""});setShowClientForm(true)}} disabled={!companyId} className="rounded-xl bg-gradient-to-r from-[#ed1c35] to-[#c9152b] px-5 py-3 text-sm font-bold text-white"><Plus size={16} className="mr-1 inline"/> Novo cliente</button>
              </div>
              {showFilters&&<div className="grid gap-3 rounded-xl border border-[#344b68] bg-[#0b192b] p-4 sm:grid-cols-2 xl:grid-cols-4">
                <label className="text-xs text-slate-400">Aplicativo<select value={appFilter} onChange={e=>setAppFilter(e.target.value)} className={inputClass}><option value="todos">Todos</option>{Array.from(new Set(clients.filter(x=>x.empresa_id===companyId).map(x=>x.aplicativo).filter(Boolean))).map(x=><option key={x} value={x??""}>{x}</option>)}</select></label>
                <label className="text-xs text-slate-400">Plano<select value={planFilter} onChange={e=>setPlanFilter(e.target.value)} className={inputClass}><option value="todos">Todos</option><option value="mensal">Mensal</option><option value="trimestral">Trimestral</option><option value="semestral">Semestral</option><option value="anual">Anual</option></select></label>
                <label className="text-xs text-slate-400">Vencimento a partir de<input type="date" value={dueFrom} onChange={e=>setDueFrom(e.target.value)} className={inputClass}/></label>
                <label className="text-xs text-slate-400">Vencimento até<input type="date" value={dueTo} min={dueFrom||undefined} onChange={e=>setDueTo(e.target.value)} className={inputClass}/></label>
              </div>}
            </div>
            <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-[#2b3d57] bg-gradient-to-br from-[#101e31] to-[#091321] shadow-xl shadow-black/20">
              <div
                ref={clientTableScrollRef}
                className={`w-full overflow-x-auto overscroll-x-contain [scrollbar-width:thin] ${isDraggingClientTable ? "cursor-grabbing" : isOverClientTableText ? "cursor-text" : "cursor-grab"}`}
                style={{ touchAction: "auto", WebkitOverflowScrolling: "touch" }}
                onPointerDown={(event) => {
                  // No celular/tablet, preservar a rolagem horizontal nativa por toque.
                  if (event.pointerType !== "mouse") return;
                  if (event.button !== 0) return;
                  const target = event.target as HTMLElement;
                  if (target.closest("button, a, input, select, textarea")) return;
                  const cell = target.closest("td, th");
                  if (cell && isPointOverClientText(cell as HTMLElement, event.clientX, event.clientY)) return;
                  clientTableDragRef.current = { pointerId: event.pointerId, startX: event.clientX, scrollLeft: event.currentTarget.scrollLeft, moved: false };
                }}
                onPointerMove={(event) => {
                  // O gesto touch é tratado pela rolagem nativa do navegador.
                  if (event.pointerType !== "mouse") return;
                  const drag = clientTableDragRef.current;
                  if (!drag || drag.pointerId !== event.pointerId) {
                    const target = event.target as HTMLElement;
                    const cell = target.closest("td, th");
                    setIsOverClientTableText(!!cell && isPointOverClientText(cell as HTMLElement, event.clientX, event.clientY));
                    return;
                  }
                  const delta = event.clientX - drag.startX;
                  if (!drag.moved && Math.abs(delta) > 6) {
                    drag.moved = true;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setIsDraggingClientTable(true);
                  }
                  if (drag.moved) {
                    event.preventDefault();
                    event.currentTarget.scrollLeft = drag.scrollLeft - delta;
                  }
                }}
                onPointerUp={(event) => {
                  if (clientTableDragRef.current?.pointerId === event.pointerId) {
                    clientTableDragRef.current = null;
                    setIsDraggingClientTable(false);
                    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                  }
                }}
                onPointerCancel={() => { clientTableDragRef.current = null; setIsDraggingClientTable(false); }}
                onLostPointerCapture={() => { clientTableDragRef.current = null; setIsDraggingClientTable(false); }}
              >
                <table className="w-full min-w-[1200px] table-fixed text-center text-sm">
                  <colgroup><col style={{width:"9%"}}/><col style={{width:"9%"}}/><col style={{width:"9%"}}/><col style={{width:"8%"}}/><col style={{width:"5%"}}/><col style={{width:"9%"}}/><col style={{width:"13%"}}/><col style={{width:"7%"}}/><col style={{width:"8%"}}/><col style={{width:"13%"}}/><col style={{width:"10%"}}/></colgroup>
                  <thead className="bg-gradient-to-r from-[#7f1021] to-[#a51028] text-[13px] font-bold uppercase tracking-wide text-white">
                    <tr>
                      <th className="px-3 py-3 text-left">Cliente</th><th className="px-3 py-3">Indicação</th><th className="px-4 py-3 text-left">Observação</th><th className="px-2 py-3">Plano</th><th className="px-2 py-3">Acesso</th><th className="px-3 py-3">Servidor</th><th className="px-3 py-3 text-left">Aplicativo</th><th className="px-2 py-3">Valor</th><th className="px-2 py-3">Vencimento</th><th className="px-2 py-3">Status</th><th className="px-2 py-3">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                                        {showClientForm && !editingClient && <tr><td colSpan={11} className="p-4"><form onSubmit={addClient} className="w-full rounded-2xl border border-[#344b68] bg-[#0b192b] p-6 shadow-lg shadow-black/20">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                <div className="lg:col-span-2">{field("Nome completo",<input required value={clientForm.nome} onChange={e=>setClientForm({...clientForm,nome:e.target.value})} placeholder="Nome completo do cliente" className={inputClass+" min-h-11"}/>)}</div>
                {field("Plano",<input value={clientForm.plano} onChange={e=>setClientForm({...clientForm,plano:e.target.value})} placeholder="Ex.: Mensal" className={inputClass}/>)}
                {field("Quantidade de acessos",<input type="number" min="1" value={clientForm.telas} onChange={e=>setClientForm({...clientForm,telas:e.target.value})} className={inputClass}/>)}
                {field("Valor (R$)",<input type="number" min="0" step="0.01" value={clientForm.valor} onChange={e=>setClientForm({...clientForm,valor:e.target.value})} className={inputClass}/>)}
                {field("Vencimento",<input type="date" value={clientForm.vencimento} onChange={e=>setClientForm({...clientForm,vencimento:e.target.value})} className={inputClass}/>)}
                {field("Indicação",<input inputMode="numeric" value={clientForm.indicacao} onChange={e=>setClientForm({...clientForm,indicacao:e.target.value.replace(/[^0-9]/g,"")})} placeholder="Número da indicação" className={inputClass}/>)}
              </div>
              <div className="my-5 border-t border-[#344b68] pt-4">
                <p className="mb-3 text-sm font-semibold text-white">Informações do aplicativo</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field("Servidor",<input value={clientForm.servidor} onChange={e=>setClientForm({...clientForm,servidor:e.target.value})} placeholder="Nome ou endereço do servidor" className={inputClass}/>)}
                  {field("Aplicativo",<input value={clientForm.aplicativo} onChange={e=>setClientForm({...clientForm,aplicativo:e.target.value})} className={inputClass}/>)}
                  {field("Valor do aplicativo (R$)",<input type="number" min="0" step="0.01" value={clientForm.valor_aplicativo} onChange={e=>setClientForm({...clientForm,valor_aplicativo:e.target.value})} className={inputClass}/>)}
                  {field("TV",<input value={clientForm.tv} onChange={e=>setClientForm({...clientForm,tv:e.target.value})} className={inputClass}/>)}
                  {field("Validade do aplicativo",<div className="grid grid-cols-2 gap-2"><div><span className="mb-1 block text-xs text-muted">Data 1</span><input type="date" value={clientForm.app_vencimento} onChange={e=>setClientForm({...clientForm,app_vencimento:e.target.value})} className={inputClass}/></div><div><span className="mb-1 block text-xs text-muted">Data 2</span><input type="date" value={clientForm.app_vencimento2} onChange={e=>setClientForm({...clientForm,app_vencimento2:e.target.value})} className={inputClass}/></div></div>)}
                  {field("MAC",<input value={clientForm.mac} onChange={e=>setClientForm({...clientForm,mac:e.target.value})} className={inputClass}/>)}
                  {field("Chave",<input value={clientForm.chave} onChange={e=>setClientForm({...clientForm,chave:e.target.value})} className={inputClass}/>)}
                  {field("Status",<select value={clientForm.status} onChange={e=>setClientForm({...clientForm,status:e.target.value})} className={inputClass}><option value="ativo">Ativo</option><option value="inativo">Inativo</option></select>)}
                  <div className="lg:col-span-2">{field("Observações",<textarea rows={3} value={clientForm.observacoes} onChange={e=>setClientForm({...clientForm,observacoes:e.target.value})} placeholder="Digite observações completas..." className={inputClass+" min-h-24 resize-y"}/>)}</div>
                </div>
              </div>
              <div className="mt-4 flex gap-2"><button disabled={busy} className="rounded-xl bg-[#ed1c35] px-4 py-2.5 text-sm font-semibold">{busy?"Salvando...":editingClient?"Salvar alterações":"Salvar cliente"}</button><button type="button" onClick={()=>setShowClientForm(false)} className="rounded-xl border border-line px-4 py-2.5 text-sm">Cancelar</button></div>
            </form></td></tr>}
                    {pagedClients.map(c=>{const sub=subscriptions.filter(s=>s.cliente_id===c.id).sort((a,b)=>b.data_vencimento.localeCompare(a.data_vencimento))[0];const days=sub?Math.ceil((new Date(sub.data_vencimento+"T12:00:00").getTime()-new Date(today()+"T12:00:00").getTime())/86400000):null;const status=!sub?"Sem assinatura":days!<0?"Vencido":days===0?"Vence hoje":days!<=7?"Vencimento próximo":"Ativo";return <><tr key={c.id} className="border-t border-white/[0.07] align-top text-sm transition-colors hover:bg-[#203a59]/35">
                      <td className="px-3 py-3 text-left align-middle"><div className="whitespace-normal break-words font-semibold leading-6 text-white">{c.nome}</div></td>
                      <td className="px-3 py-3 whitespace-nowrap text-center">{c.indicacao||"—"}</td>
                      <td className={`max-w-[280px] px-4 py-3 text-left text-sm leading-5 ${getObservationColor(c.observacoes)}`}><div className="whitespace-normal break-words">{c.observacoes||"—"}</div></td>
                      
                      
                      <td className="px-3 py-3 whitespace-normal break-words">{sub?.nome_plano||"Sem plano"}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{sub?sub.quantidade_telas:"—"}</td>
                      <td className="px-3 py-3 whitespace-normal break-words">{c.servidor||"—"}</td>
                      <td className="px-3 py-3 whitespace-normal break-words text-left text-sm leading-6">{c.aplicativo||"—"}</td>
                      
                      <td className="px-3 py-3 whitespace-nowrap font-bold text-emerald-400">{sub?money(sub.valor):"—"}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{sub?new Date(sub.data_vencimento+"T12:00:00").toLocaleDateString("pt-BR"):"—"}</td>
                      <td className="px-3 py-3 text-center align-middle"><span className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${!sub?"bg-slate-800 text-slate-300":days!<0?"bg-rose-950 text-rose-300":days!<=7?"bg-amber-950 text-amber-300":"bg-emerald-950 text-emerald-300"}`}>{status}</span></td>
                      <td className="px-2 py-3 whitespace-nowrap"><div className="flex items-center justify-center gap-1.5"><button title="Editar cliente" aria-label="Editar cliente" onClick={()=>editClient(c)} className="shrink-0 rounded-lg border border-sky-400/25 bg-sky-500/10 p-1.5 text-sky-300 transition hover:border-sky-400/60 hover:bg-sky-500/20"><Pencil size={15}/></button><button title="Renovar cliente" aria-label="Renovar cliente" onClick={()=>void renewClient(c)} disabled={busy} className="shrink-0 rounded-lg border border-emerald-400/25 bg-emerald-500/10 p-1.5 text-emerald-300 transition hover:border-emerald-400/60 hover:bg-emerald-500/20 disabled:opacity-40"><RefreshCw size={15}/></button><button title="Excluir cliente" aria-label="Excluir cliente" onClick={()=>statusFilter==="proximo"||statusFilter==="vencido"?setClientActionTarget(c):void deleteClient(c)} className="shrink-0 rounded-lg border border-rose-400/25 bg-rose-500/10 p-1.5 text-rose-300 transition hover:border-rose-400/60 hover:bg-rose-500/20"><Trash2 size={15}/></button></div></td>
                    </tr>
                    {showClientForm && editingClient === c.id && <tr><td colSpan={9} className="p-4"><form onSubmit={addClient} className="w-full rounded-2xl border border-[#344b68] bg-[#0b192b] p-6 shadow-lg shadow-black/20">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                <div className="lg:col-span-2">{field("Nome completo",<input required value={clientForm.nome} onChange={e=>setClientForm({...clientForm,nome:e.target.value})} placeholder="Nome completo do cliente" className={inputClass+" min-h-11"}/>)}</div>
                {field("Plano",<input value={clientForm.plano} onChange={e=>setClientForm({...clientForm,plano:e.target.value})} placeholder="Ex.: Mensal" className={inputClass}/>)}
                {field("Quantidade de acessos",<input type="number" min="1" value={clientForm.telas} onChange={e=>setClientForm({...clientForm,telas:e.target.value})} className={inputClass}/>)}
                {field("Valor (R$)",<input type="number" min="0" step="0.01" value={clientForm.valor} onChange={e=>setClientForm({...clientForm,valor:e.target.value})} className={inputClass}/>)}
                {field("Vencimento",<input type="date" value={clientForm.vencimento} onChange={e=>setClientForm({...clientForm,vencimento:e.target.value})} className={inputClass}/>)}
                {field("Indicação",<input inputMode="numeric" value={clientForm.indicacao} onChange={e=>setClientForm({...clientForm,indicacao:e.target.value.replace(/[^0-9]/g,"")})} placeholder="Número da indicação" className={inputClass}/>)}
              </div>
              <div className="my-5 border-t border-[#344b68] pt-4">
                <p className="mb-3 text-sm font-semibold text-white">Informações do aplicativo</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {field("Servidor",<input value={clientForm.servidor} onChange={e=>setClientForm({...clientForm,servidor:e.target.value})} placeholder="Nome ou endereço do servidor" className={inputClass}/>)}
                  {field("Aplicativo",<input value={clientForm.aplicativo} onChange={e=>setClientForm({...clientForm,aplicativo:e.target.value})} className={inputClass}/>)}
                  {field("Valor do aplicativo (R$)",<input type="number" min="0" step="0.01" value={clientForm.valor_aplicativo} onChange={e=>setClientForm({...clientForm,valor_aplicativo:e.target.value})} className={inputClass}/>)}
                  {field("TV",<input value={clientForm.tv} onChange={e=>setClientForm({...clientForm,tv:e.target.value})} className={inputClass}/>)}
                  {field("Validade do aplicativo",<div className="grid grid-cols-2 gap-2"><div><span className="mb-1 block text-xs text-muted">Data 1</span><input type="date" value={clientForm.app_vencimento} onChange={e=>setClientForm({...clientForm,app_vencimento:e.target.value})} className={inputClass}/></div><div><span className="mb-1 block text-xs text-muted">Data 2</span><input type="date" value={clientForm.app_vencimento2} onChange={e=>setClientForm({...clientForm,app_vencimento2:e.target.value})} className={inputClass}/></div></div>)}
                  {field("MAC",<input value={clientForm.mac} onChange={e=>setClientForm({...clientForm,mac:e.target.value})} className={inputClass}/>)}
                  {field("Chave",<input value={clientForm.chave} onChange={e=>setClientForm({...clientForm,chave:e.target.value})} className={inputClass}/>)}
                  {field("Status",<select value={clientForm.status} onChange={e=>setClientForm({...clientForm,status:e.target.value})} className={inputClass}><option value="ativo">Ativo</option><option value="inativo">Inativo</option></select>)}
                  <div className="lg:col-span-2">{field("Observações",<textarea rows={3} value={clientForm.observacoes} onChange={e=>setClientForm({...clientForm,observacoes:e.target.value})} placeholder="Digite observações completas..." className={inputClass+" min-h-24 resize-y"}/>)}</div>
                </div>
              </div>
              <div className="mt-4 flex gap-2"><button disabled={busy} className="rounded-xl bg-[#ed1c35] px-4 py-2.5 text-sm font-semibold">{busy?"Salvando...":editingClient?"Salvar alterações":"Salvar cliente"}</button><button type="button" onClick={()=>setShowClientForm(false)} className="rounded-xl border border-line px-4 py-2.5 text-sm">Cancelar</button></div>
            </form></td></tr>}
                    </>})}
                    {!filteredClients.length&&<tr><td colSpan={11} className="p-8 text-center text-muted">Nenhum cliente encontrado nesta empresa.</td></tr>}
                  </tbody>
                </table>
              <div className="flex flex-col gap-2 border-t border-[#344b68] bg-[#080e18] p-2 text-sm text-slate-300 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#344b68] bg-[#14243a] px-3 py-3 sm:min-w-[260px]">
                  {search.trim() ? (
                    <>
                      <span className="text-sm font-bold text-white">Resultado da busca</span>
                      <span className="text-sm font-semibold text-slate-300">
                        Exibindo {filteredClients.length ? (clientPage-1)*clientPageSize+1 : 0} a {Math.min(clientPage*clientPageSize,filteredClients.length)} de {filteredClients.length} encontrados
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-semibold text-slate-300">
                      Exibindo {filteredClients.length ? (clientPage-1)*clientPageSize+1 : 0} a {Math.min(clientPage*clientPageSize,filteredClients.length)} de {filteredClients.length} clientes
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-sm"><label className="flex items-center gap-2 text-sm">Linhas por página:<select value={clientPageSize} onChange={e=>{setClientPageSize(Number(e.target.value));setClientPage(1)}} className="rounded-lg border border-[#344b68] bg-[#111c2c] px-2 py-1 text-sm text-white"><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select></label>
                  <button disabled={clientPage===1} onClick={()=>setClientPage(1)} className="rounded-lg border border-[#344b68] p-1.5 disabled:opacity-30"><ChevronsLeft size={16}/></button><button disabled={clientPage===1} onClick={()=>setClientPage(p=>Math.max(1,p-1))} className="rounded-lg border border-[#344b68] p-2 disabled:opacity-30"><ChevronLeft size={16}/></button><span className="px-2 text-sm font-semibold">{clientPage} / {clientPageCount}</span><button disabled={clientPage===clientPageCount} onClick={()=>setClientPage(p=>Math.min(clientPageCount,p+1))} className="rounded-lg border border-[#344b68] p-2 disabled:opacity-30"><ChevronRight size={16}/></button><button disabled={clientPage===clientPageCount} onClick={()=>setClientPage(clientPageCount)} className="rounded-lg border border-[#344b68] p-2 disabled:opacity-30"><ChevronsRight size={16}/></button>
                </div>
              </div>
              </div>
            </div>
          </>}
          {tab==="financeiro" && <>
            
            <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-5">{[{label:"Total recebido",value:money(received),hint:"Entradas confirmadas no período",icon:ArrowDownCircle,color:"text-emerald-300",tone:"from-emerald-500/20"},{label:"Despesas pagas",value:money(spent),hint:"Despesas pagas no período",icon:ArrowUpCircle,color:"text-rose-300",tone:"from-rose-500/20"},{label:"Saldo recebido",value:money(received-spent),hint:"Recebido menos despesas pagas no período",icon:Activity,color:received-spent>=0?"text-sky-300":"text-rose-300",tone:"from-sky-500/20"},{label:"A receber",value:money(pendingPayments),hint:"Pendentes com vencimento no período",icon:Wallet,color:"text-amber-300",tone:"from-amber-500/20"},{label:"A pagar",value:money(pendingExpenses),hint:"Pendentes com vencimento no período",icon:CreditCard,color:"text-orange-300",tone:"from-orange-500/20"}].map(x=><article key={x.label} className="relative overflow-hidden rounded-2xl border border-[#2b3d57] bg-gradient-to-br from-[#172943] via-[#101c2e] to-[#0a1220] p-5 shadow-lg shadow-black/20"><div className={`absolute inset-0 bg-gradient-to-br ${x.tone} to-transparent opacity-70`}/><div className="relative"><div className="flex items-center justify-between"><p className="text-base font-semibold text-slate-200">{x.label}</p><span className="rounded-xl bg-black/20 p-2"><x.icon size={22} className={x.color}/></span></div><p className={`mt-5 text-[1.7rem] font-extrabold tracking-tight ${x.color}`}>{x.value}</p><p className="mt-3 border-t border-white/10 pt-3 text-sm text-slate-400">{x.hint}</p></div></article>)}</div>
            <article className="mt-5 w-full min-w-0 overflow-hidden rounded-2xl border border-[#2b3d57] bg-gradient-to-br from-[#101e31] to-[#091321] shadow-xl shadow-black/20">
              <div className="flex flex-wrap items-center justify-end gap-3 border-b border-white/[0.07] bg-[#0b192b] px-5 py-4"><div className="flex items-center gap-2"><div className="relative"><button onClick={()=>{setShowNewEntryMenu(v=>!v);setShowFinanceFilterMenu(false);}} disabled={!companyId} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#ed1c35] px-4 py-2 text-xs font-bold text-white shadow-md shadow-rose-950/30 transition hover:bg-rose-500 disabled:opacity-50"><Plus size={14}/> Novo Lançamento <ChevronDown size={14}/></button>{showNewEntryMenu&&<div className="absolute left-0 top-full z-30 mt-2 w-44 rounded-xl border border-[#3b5274] bg-[#101c2e] p-1.5 shadow-xl"><button onClick={()=>{setShowPaymentForm(true);setShowExpenseForm(false);setShowNewEntryMenu(false);}} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-emerald-300 hover:bg-white/10"><ArrowDownCircle size={16}/> Recebimento</button><button onClick={()=>{setShowExpenseForm(true);setShowPaymentForm(false);setShowNewEntryMenu(false);}} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-semibold text-rose-300 hover:bg-white/10"><ArrowUpCircle size={16}/> Despesa</button></div>}</div><button type="button" onClick={()=>setShowAllFinanceEntries(v=>!v)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-sky-500/50 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-500/20">{showAllFinanceEntries?"Mostrar 10":"Ver tudo"}</button><div className="relative"><button onClick={()=>{setShowFinanceFilterMenu(v=>!v);setShowNewEntryMenu(false);}} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#3b5274] bg-[#101c2e] px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-white/5"><SlidersHorizontal size={14}/> Filtros <ChevronDown size={14}/></button>{showFinanceFilterMenu&&<div className="absolute right-0 top-full z-30 mt-2 w-40 rounded-xl border border-[#3b5274] bg-[#101c2e] p-1.5 shadow-xl">{[{value:"todos",label:"Todos"},{value:"recebimentos",label:"Recebimentos"},{value:"despesas",label:"Despesas"}].map(option=><button key={option.value} onClick={()=>{setFinanceFilter(option.value as "todos"|"recebimentos"|"despesas");setShowFinanceFilterMenu(false);}} className={`block w-full rounded-lg px-3 py-2.5 text-left text-sm font-semibold ${financeFilter===option.value?"bg-[#ed1c35]/20 text-white":"text-slate-300 hover:bg-white/10"}`}>{option.label}</button>)}</div>}</div></div></div>
            {showPaymentForm&&<div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4"><form onSubmit={addPayment} className="my-auto w-full max-w-3xl rounded-2xl border border-[#2b3d57] bg-gradient-to-br from-[#101e31] to-[#091321] p-5 shadow-2xl shadow-black/40 sm:p-7"><div className="mb-6 flex items-center justify-between"><h3 className="text-xl font-bold text-white">{editingPayment?"Editar recebimento":"Novo recebimento"}</h3><button type="button" onClick={()=>{setShowPaymentForm(false);setEditingPayment(null);}} className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"><X size={18}/></button></div><div className="grid gap-4 sm:grid-cols-2">{field("Descrição",<input value={paymentForm.descricao} onChange={e=>setPaymentForm({...paymentForm,descricao:e.target.value})} placeholder="Ex.: Pagamento de cliente" className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Categoria",<input value={paymentForm.categoria} onChange={e=>setPaymentForm({...paymentForm,categoria:e.target.value})} placeholder="Ex.: Vendas, serviço, mensalidade" className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Valor (R$)",<input required type="number" min="0.01" step="0.01" value={paymentForm.valor} onChange={e=>setPaymentForm({...paymentForm,valor:e.target.value})} placeholder="0,00" className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Data do lançamento",<input required type="date" value={paymentForm.data_pagamento} onChange={e=>setPaymentForm({...paymentForm,data_pagamento:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Vencimento (opcional)",<input type="date" value={paymentForm.data_vencimento} onChange={e=>setPaymentForm({...paymentForm,data_vencimento:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Forma de pagamento",<select value={paymentForm.forma_pagamento} onChange={e=>setPaymentForm({...paymentForm,forma_pagamento:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="cartao">Cartão</option><option value="transferencia">Transferência</option><option value="outro">Outro</option></select>)}{field("Situação",<select value={paymentForm.status} onChange={e=>setPaymentForm({...paymentForm,status:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}><option value="pago">Pago / recebido</option><option value="pendente">Pendente</option></select>)}<div className="sm:col-span-2">{field("Observações (opcional)",<textarea value={paymentForm.observacoes} onChange={e=>setPaymentForm({...paymentForm,observacoes:e.target.value})} placeholder="Informações adicionais" rows={3} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}</div></div><div className="mt-6 flex flex-wrap justify-end gap-3"><button type="button" onClick={()=>{setShowPaymentForm(false);setEditingPayment(null);}} className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Cancelar</button><button disabled={busy} className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50">Salvar recebimento</button></div></form></div>}
            {showExpenseForm&&<div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4"><form onSubmit={addExpense} className="my-auto w-full max-w-3xl rounded-2xl border border-[#2b3d57] bg-gradient-to-br from-[#101e31] to-[#091321] p-5 shadow-2xl shadow-black/40 sm:p-7"><div className="mb-6 flex items-center justify-between"><h3 className="text-xl font-bold text-white">{editingExpense?"Editar despesa":"Nova despesa"}</h3><button type="button" onClick={()=>{setShowExpenseForm(false);setEditingExpense(null);}} className="rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"><X size={18}/></button></div><div className="grid gap-4 sm:grid-cols-2">{field("Descrição",<input required value={expenseForm.descricao} onChange={e=>setExpenseForm({...expenseForm,descricao:e.target.value})} placeholder="Ex.: Compra de material" className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Categoria",<input required value={expenseForm.categoria} onChange={e=>setExpenseForm({...expenseForm,categoria:e.target.value})} placeholder="Ex.: Internet, ferramentas" className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Valor (R$)",<input required type="number" min="0.01" step="0.01" value={expenseForm.valor} onChange={e=>setExpenseForm({...expenseForm,valor:e.target.value})} placeholder="0,00" className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Data do lançamento",<input required type="date" value={expenseForm.data_pagamento||today()} onChange={e=>setExpenseForm({...expenseForm,data_pagamento:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Vencimento (opcional)",<input type="date" value={expenseForm.data_vencimento} onChange={e=>setExpenseForm({...expenseForm,data_vencimento:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}{field("Forma de pagamento",<select value={expenseForm.forma_pagamento} onChange={e=>setExpenseForm({...expenseForm,forma_pagamento:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="cartao">Cartão</option><option value="transferencia">Transferência</option><option value="outro">Outro</option></select>)}{field("Situação",<select value={expenseForm.status} onChange={e=>setExpenseForm({...expenseForm,status:e.target.value})} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}><option value="pendente">Pendente</option><option value="pago">Pago</option></select>)}<div className="sm:col-span-2">{field("Observações (opcional)",<textarea value={expenseForm.observacoes} onChange={e=>setExpenseForm({...expenseForm,observacoes:e.target.value})} placeholder="Informações adicionais" rows={3} className={`${inputClass} !bg-[#172943] !border-[#405675] text-white placeholder:text-slate-400 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-500/20`}/>)}</div></div><div className="mt-6 flex flex-wrap justify-end gap-3"><button type="button" onClick={()=>{setShowExpenseForm(false);setEditingExpense(null);}} className="rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">Cancelar</button><button disabled={busy} className="rounded-xl bg-[#ed1c35] px-5 py-3 text-sm font-bold text-white hover:bg-rose-500 disabled:opacity-50">Salvar despesa</button></div></form></div>}
            <div className="border-t border-white/10">              <div className="overflow-x-auto">
                <table className="w-full min-w-[1200px] table-fixed text-center text-sm text-slate-100">
                  <thead className="bg-gradient-to-r from-[#7f1021] to-[#a51028] text-[13px] font-bold uppercase tracking-wide text-white"><tr>
                    <th className="whitespace-nowrap px-3 py-4 text-center align-middle">Tipo</th><th className="whitespace-nowrap px-3 py-4 text-left align-middle">Descrição</th><th className="whitespace-nowrap px-3 py-4 text-left align-middle">Categoria</th><th className="whitespace-nowrap px-3 py-4 text-center align-middle">Valor</th><th className="whitespace-nowrap px-3 py-4 text-center align-middle">Vencimento</th><th className="whitespace-nowrap px-3 py-4 text-center align-middle">Recebido / pago em</th><th className="whitespace-nowrap px-3 py-4 text-center align-middle">Forma</th><th className="whitespace-nowrap px-3 py-4 text-center align-middle">Status</th><th className="whitespace-nowrap px-3 py-4 text-center align-middle">Ações</th>
                  </tr></thead>
                  <tbody>
                    {visibleFinanceEntries.map(entry=>entry.entryType==="recebimento" ? <tr key={`recebimento-${entry.id}`} className="border-t border-white/[0.07] align-top text-sm transition-colors hover:bg-[#203a59]/35">
                      <td className="px-3 py-4 text-center align-middle"><span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-semibold text-emerald-300">Recebimento</span></td>
                      <td className="px-3 py-4 text-left align-middle"><div>{entry.descricao||"Recebimento"}</div>{entry.observacoes?.trim()&&<div className="mt-1 max-w-[320px] whitespace-normal text-xs font-normal text-slate-400">Obs.: {entry.observacoes}</div>}</td>
                      <td className="px-3 py-4 text-left align-middle">{entry.categoria||"—"}</td><td className="px-3 py-4 text-center align-middle font-bold text-emerald-300">{money(entry.valor)}</td>
                      <td className="px-3 py-4 text-center align-middle">{entry.data_vencimento ? formatDate(entry.data_vencimento) : ""}</td><td className="px-3 py-4 text-center align-middle">{formatDate(entry.data_pagamento)}</td><td className="px-3 py-4 text-center align-middle">{entry.forma_pagamento||"—"}</td>
                      <td className="px-3 py-4 text-center align-middle">{entry.status==="pago"?<span className="inline-flex rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">Recebido</span>:<button type="button" disabled={busy} onClick={()=>void confirmFinanceStatus("recebimento",entry.id)} title="Clique para confirmar o recebimento" className="inline-flex cursor-pointer rounded-full border border-amber-400/50 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 transition hover:border-emerald-400 hover:bg-emerald-500/15 hover:text-emerald-300 disabled:cursor-wait disabled:opacity-50">A receber</button>}</td>
                      <td className="px-3 py-4 text-center align-middle"><div className="flex justify-center gap-1.5"><button title="Editar" onClick={()=>{setEditingPayment(entry.id);setPaymentForm({descricao:entry.descricao||"",categoria:entry.categoria||"",valor:String(entry.valor),data_vencimento:entry.data_vencimento||"",data_pagamento:entry.data_pagamento||today(),forma_pagamento:entry.forma_pagamento||"pix",status:entry.status,observacoes:entry.observacoes||""});setShowPaymentForm(true);setShowExpenseForm(false);}} className="rounded-md border border-sky-500/30 p-1.5 text-sky-300 hover:bg-sky-500/10"><Pencil size={14}/></button><button title="Excluir" onClick={()=>void deleteFinance("pagamentos",entry.id)} className="rounded-md border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-500/10"><Trash2 size={14}/></button></div></td>
                    </tr> : <tr key={`despesa-${entry.id}`} className="border-t border-white/[0.07] align-top text-sm transition-colors hover:bg-[#203a59]/35">
                      <td className="px-3 py-4 text-center align-middle"><span className="rounded-full bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-300">Despesa</span></td>
                      <td className="px-3 py-4 text-left align-middle"><div>{entry.descricao}</div>{entry.observacoes?.trim()&&<div className="mt-1 max-w-[320px] whitespace-normal text-xs font-normal text-slate-400">Obs.: {entry.observacoes}</div>}</td>
                      <td className="px-3 py-4 text-left align-middle">{entry.categoria||"—"}</td><td className="px-3 py-4 text-center align-middle font-bold text-rose-300">{money(entry.valor)}</td>
                      <td className="px-3 py-4 text-center align-middle">{entry.data_vencimento ? formatDate(entry.data_vencimento) : ""}</td><td className="px-3 py-4 text-center align-middle">{formatDate(entry.data_pagamento)}</td><td className="px-3 py-4 text-center align-middle">{entry.forma_pagamento||"—"}</td>
                      <td className="px-3 py-4 text-center align-middle">{entry.status==="pago"?<span className="inline-flex rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300">Pago</span>:<button type="button" disabled={busy} onClick={()=>void confirmFinanceStatus("despesa",entry.id)} title="Clique para confirmar o pagamento" className="inline-flex cursor-pointer rounded-full border border-amber-400/50 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 transition hover:border-rose-400 hover:bg-rose-500/15 hover:text-rose-300 disabled:cursor-wait disabled:opacity-50">A pagar</button>}</td>
                      <td className="px-3 py-4 text-center align-middle"><div className="flex justify-center gap-1.5"><button title="Editar" onClick={()=>{setEditingExpense(entry.id);setExpenseForm({descricao:entry.descricao,categoria:entry.categoria||"",valor:String(entry.valor),data_vencimento:entry.data_vencimento||"",data_pagamento:entry.data_pagamento||"",forma_pagamento:entry.forma_pagamento||"pix",status:entry.status,observacoes:entry.observacoes||""});setShowExpenseForm(true);setShowPaymentForm(false);}} className="rounded-md border border-sky-500/30 p-1.5 text-sky-300 hover:bg-sky-500/10"><Pencil size={14}/></button><button title="Excluir" onClick={()=>void deleteFinance("despesas",entry.id)} className="rounded-md border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-500/10"><Trash2 size={14}/></button></div></td>
                    </tr>)}
                    {!financeEntries.length&&<tr><td colSpan={9} className="p-8 text-center text-slate-400">Nenhuma movimentação encontrada neste filtro.</td></tr>}
                    {!!financeEntries.length&&<tr className="border-t border-white/[0.07] bg-[#0b192b]"><td colSpan={9} className="px-4 py-3 text-xs font-semibold text-slate-400">{showAllFinanceEntries?`Exibindo todos os ${financeEntries.length} lançamentos`:`Exibindo os ${visibleFinanceEntries.length} lançamentos mais recentes`}</td></tr>}
                  </tbody>
                </table>
              </div>
              </div>
            </article>
          </>}
        </div>
      </section>
      {clientActionTarget&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/75 p-4"><div role="dialog" aria-modal="true" aria-labelledby="client-action-title" className="w-full max-w-md rounded-2xl border border-[#344b68] bg-[#0b192b] p-5 shadow-2xl"><div className="mb-4 flex items-center justify-between"><h3 id="client-action-title" className="text-lg font-bold text-white">O que deseja fazer?</h3><button type="button" disabled={busy} onClick={()=>setClientActionTarget(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18}/></button></div><p className="mb-5 text-sm text-slate-300">Cliente: <strong className="text-white">{clientActionTarget.nome}</strong></p><div className="grid gap-3"><button type="button" disabled={busy} onClick={()=>void archiveClient(clientActionTarget)} className="flex items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-left text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"><Archive size={21}/><span><strong className="block">Arquivar</strong><span className="mt-1 block text-xs text-amber-100/70">Retira dos cards Vencendo e Vencidos. O cadastro continua salvo e poderá ser recuperado.</span></span></button><button type="button" disabled={busy} onClick={()=>void deleteClient(clientActionTarget)} className="flex items-center gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-left text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50"><Trash2 size={21}/><span><strong className="block">Excluir permanentemente</strong><span className="mt-1 block text-xs text-rose-100/70">Apaga o cadastro do cliente. Esta ação não poderá ser desfeita.</span></span></button></div><div className="mt-5 flex justify-end"><button type="button" disabled={busy} onClick={()=>setClientActionTarget(null)} className="rounded-xl border border-[#344b68] px-4 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50">Cancelar</button></div></div></div>}
      {showCompanyForm&&<div className="fixed inset-0 z-40 grid place-items-center bg-black/70 p-4"><form onSubmit={addCompany} className="w-full max-w-md rounded-2xl border border-line bg-panel p-5"><div className="mb-4 flex items-center justify-between"><h3 className="font-semibold">{editingCompanyId ? "Editar empresa" : "Cadastrar empresa"}</h3><button type="button" onClick={()=>{setShowCompanyForm(false);setEditingCompanyId(null);setCompanyName("");}}><X size={18}/></button></div><label className="block text-sm text-slate-300">Nome da empresa<input required value={companyName} onChange={e=>setCompanyName(e.target.value)} className={inputClass+" mt-2"}/></label><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={()=>{setShowCompanyForm(false);setEditingCompanyId(null);setCompanyName("");}} className="rounded-xl border border-line px-4 py-2 text-sm">Cancelar</button><button disabled={busy} className="rounded-xl bg-[#ed1c35] px-4 py-2 text-sm font-semibold">Salvar</button></div></form></div>}
    </main>
  );
}
