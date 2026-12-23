// src/components/trainer/business_dashboard.tsx

'use client'

/**
 * Business Dashboard — Trainer revenue, Stripe Connect onboarding,
 * subscriptions, packages, payments, and analytics.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Euro, TrendingUp, Users, Package, CreditCard, Download,
  RefreshCw, Plus, Activity, AlertCircle, CheckCircle, ExternalLink,
  Clock, FileText, ArrowUpRight, ArrowDownRight, Zap, Shield,
  Wallet, BarChart3, Link2,
} from 'lucide-react';
import { notify } from '@/lib/notify';
import { PlansTab, PackagesTab, euro } from './offer_tabs';

// ============================================================================
// TYPES
// ============================================================================

interface ConnectStatus {
  hasAccount: boolean;
  accountId?: string;
  isOnboarded: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted?: boolean;
}

interface BusinessDashboardData {
  revenueMetrics: {
    totalRevenue: number;
    netEarnings: number;
    commission: number;
    sessionsRevenue: number;
    packagesRevenue: number;
    subscriptionsRevenue: number;
    previousPeriodRevenue: number;
    growth: number;
    averageSessionPrice: number;
    totalSessions: number;
    totalPackagesSold: number;
    activeSubscriptions: number;
  };
  paymentAnalytics: {
    totalPayments: number;
    successfulPayments: number;
    failedPayments: number;
    refundedPayments: number;
    averagePaymentAmount: number;
    paymentMethods: Array<{ method: string; count: number }>;
    monthlyTrends: Array<{ month: string; revenue: number }>;
    clientAnalytics: Array<{ clientId: string; totalPaid: number; sessionsCount: number }>;
  };
  subscriptions: Array<{
    id: string;
    name: string;
    price: number;
    interval: string;
    features: string[];
    activeSubscribers: number;
    status: 'ACTIVE' | 'PAUSED' | 'CANCELLED';
    createdAt: Date;
  }>;
  packages: Array<{
    id: string;
    name: string;
    description?: string;
    price: number;
    sessionsIncluded: number;
    validityDays: number;
    features: string[];
    totalSold: number;
    totalRevenue: number;
    status: 'ACTIVE' | 'INACTIVE';
    createdAt: Date;
  }>;
}

interface PaymentHistoryItem {
  id: string;
  clientId: string;
  clientName: string;
  amount: number;
  description: string;
  type: 'session' | 'package' | 'subscription' | 'custom';
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  createdAt: Date;
  dueDate?: Date;
  paidAt?: Date;
}

// ============================================================================
// HELPERS
// ============================================================================

function pct(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

// ============================================================================
// STRIPE CONNECT ONBOARDING BANNER
// ============================================================================

function ConnectBanner({ status, onRefresh }: { status: ConnectStatus | null; onRefresh: () => void }) {
  const [loading, setLoading] = useState(false);
  const searchParams = useSearchParams();

  const stripeReturn = searchParams.get('stripe');

  useEffect(() => {
    if (stripeReturn === 'return' || stripeReturn === 'refresh') {
      onRefresh();
    }
  }, [stripeReturn, onRefresh]);

  const handleAction = async (action: string, country?: string) => {
    setLoading(true);
    try {
      const res = await fetch('/api/payments/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(country ? { country } : {}) }),
      });
      const data = await res.json();
      if (data.success) {
        const url = data.data.onboardingUrl || data.data.loginUrl;
        if (url) window.location.href = url;
      }
    } catch (err) {
      console.error('Connect action error:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fully onboarded — compact success strip
  if (status?.isOnboarded) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center">
            <CheckCircle className="h-5 w-5 text-emerald-600" />
          </div>
          <div>
            <p className="text-sm font-semibold text-emerald-900">Stripe Connected</p>
            <p className="text-xs text-emerald-700">Payments and payouts are active</p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="border-emerald-300 text-emerald-700 hover:bg-emerald-100"
          onClick={() => handleAction('login-link')}
          disabled={loading}
        >
          <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
          Stripe Dashboard
        </Button>
      </div>
    );
  }

  // Has account but not fully onboarded
  if (status?.hasAccount && !status.isOnboarded) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
            <AlertCircle className="h-6 w-6 text-amber-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-amber-900">Complete Your Stripe Setup</h3>
            <p className="text-sm text-amber-700 mt-1">
              Your Stripe account needs a few more details before you can accept payments.
              {!status.chargesEnabled && ' Charges are not yet enabled.'}
              {!status.payoutsEnabled && ' Payouts are not yet enabled.'}
            </p>
          </div>
          <Button
            className="bg-amber-600 hover:bg-amber-700 text-white shrink-0"
            onClick={() => handleAction('onboarding-link')}
            disabled={loading}
          >
            {loading ? <RefreshCw className="h-4 w-4 animate-spin mr-2" /> : <Zap className="h-4 w-4 mr-2" />}
            Continue Setup
          </Button>
        </div>
      </div>
    );
  }

  // No account yet — full onboarding CTA
  return (
    <div className="rounded-2xl overflow-hidden">
      <div className="bg-gradient-to-br from-brand-primary via-[#35607d] to-[#1e3a4f] p-8 text-white relative">
        {/* Subtle pattern overlay */}
        <div className="absolute inset-0 opacity-5" style={{
          backgroundImage: 'radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }} />
        <div className="relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-center gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-3">
                <Wallet className="h-5 w-5 text-white/80" />
                <span className="text-xs font-medium uppercase tracking-wider text-white/60">Powered by Stripe</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold mb-2">Start Getting Paid</h2>
              <p className="text-white/80 text-sm sm:text-base max-w-lg">
                Connect your bank account to receive payments from athletes directly.
                Secure payments, automatic payouts, and real-time analytics.
              </p>
              <div className="flex flex-wrap gap-4 mt-4 text-xs text-white/60">
                <span className="flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5" /> Secure & encrypted
                </span>
                <span className="flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5" /> Instant setup
                </span>
                <span className="flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5" /> Cards, Bancontact, iDEAL
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-3 shrink-0">
              <Button
                size="lg"
                className="bg-paper text-petrol hover:bg-cream font-semibold shadow-lg"
                onClick={() => handleAction('create-account', 'BE')}
                disabled={loading}
              >
                {loading ? (
                  <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Link2 className="h-4 w-4 mr-2" />
                )}
                Connect with Stripe
              </Button>
              <p className="text-[10px] text-white/40 text-center">Takes about 5 minutes</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// METRIC CARD
// ============================================================================

function MetricCard({ title, value, subtitle, icon: Icon, trend }: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ElementType;
  trend?: number;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">{title}</span>
        <div className="h-8 w-8 rounded-lg bg-brand-primary/5 flex items-center justify-center">
          <Icon className="h-4 w-4 text-brand-primary" />
        </div>
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <div className="flex items-center gap-1.5 mt-1">
        {trend !== undefined && (
          <span className={`inline-flex items-center text-xs font-medium ${trend >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
            {trend >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {pct(trend)}
          </span>
        )}
        <span className="text-xs text-muted-foreground">{subtitle}</span>
      </div>
    </div>
  );
}

// ============================================================================
// REVENUE BAR (simple visual bar for breakdown)
// ============================================================================

function RevenueBar({ label, amount, total, color }: { label: string; amount: number; total: number; color: string }) {
  const pctWidth = total > 0 ? Math.max((amount / total) * 100, 2) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-sm">
        <span className="text-gray-600">{label}</span>
        <span className="font-medium text-gray-900">{euro(amount)}</span>
      </div>
      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pctWidth}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export default function BusinessDashboard() {
  const { data: session } = useSession();
  const [connectStatus, setConnectStatus] = useState<ConnectStatus | null>(null);
  const [dashboardData, setDashboardData] = useState<BusinessDashboardData | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState('month');
  const [activeTab, setActiveTab] = useState('overview');
  const [paymentFilters, setPaymentFilters] = useState({ status: 'all', type: 'all', search: '' });

  const isTrainer = session?.user?.role === 'TRAINER' || session?.user?.role === 'ADMIN';

  // ---------- Fetch Connect status ----------
  const fetchConnectStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/payments/connect');
      const data = await res.json();
      if (data.success) setConnectStatus(data.data);
    } catch (err) {
      console.error('Connect status fetch error:', err);
    }
  }, []);

  // ---------- Fetch dashboard data ----------
  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/payments/trainer?action=dashboard&period=${period}`);
      const data = await res.json();
      if (data.success) setDashboardData(data.data);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [period]);

  // ---------- Fetch payment history ----------
  const fetchPaymentHistory = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        action: 'payments',
        ...(paymentFilters.status !== 'all' && { status: paymentFilters.status }),
        ...(paymentFilters.type !== 'all' && { type: paymentFilters.type }),
      });
      const res = await fetch(`/api/payments/trainer?${params}`);
      const data = await res.json();
      if (data.success) setPaymentHistory(data.data.payments);
    } catch (err) {
      console.error('Payment history fetch error:', err);
    }
  }, [paymentFilters.status, paymentFilters.type]);

  const exportEarnings = async () => {
    try {
      const res = await fetch('/api/payments/trainer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'export-report', format: 'csv', period }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      const link = document.createElement('a');
      link.href = data.data.reportUrl;
      link.download = `massimino-earnings-${period}.csv`;
      link.click();
    } catch {
      notify('The export did not work. Please try again.');
    }
  };

  useEffect(() => {
    if (!isTrainer) { setLoading(false); return; }
    fetchConnectStatus();
    fetchDashboardData();
  }, [isTrainer, fetchConnectStatus, fetchDashboardData]);

  useEffect(() => {
    if (activeTab === 'payments' && isTrainer) fetchPaymentHistory();
  }, [activeTab, isTrainer, fetchPaymentHistory]);

  // ============================================================================
  // TAB: OVERVIEW
  // ============================================================================

  const overviewTab = () => {
    if (!dashboardData) {
      return (
        <div className="text-center py-16 text-muted-foreground">
          {loading ? (
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-3" />
          ) : (
            <>
              <BarChart3 className="h-10 w-10 mx-auto mb-3 text-gray-300" />
              <p className="text-sm">No revenue data yet. Create plans or packages to get started.</p>
            </>
          )}
        </div>
      );
    }

    const m = dashboardData.revenueMetrics;
    const totalBreakdown = m.sessionsRevenue + m.packagesRevenue + m.subscriptionsRevenue;

    return (
      <div className="space-y-6">
        {/* Metric cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Total Revenue"
            value={euro(m.totalRevenue)}
            subtitle={`this ${period}`}
            icon={Euro}
            trend={m.growth}
          />
          <MetricCard
            title="Net Earnings"
            value={euro(m.netEarnings)}
            subtitle={`after ${euro(m.commission)} fees`}
            icon={TrendingUp}
          />
          <MetricCard
            title="Subscriptions"
            value={String(m.activeSubscriptions)}
            subtitle={`${euro(m.subscriptionsRevenue)} recurring`}
            icon={Users}
          />
          <MetricCard
            title="Avg. Session"
            value={euro(m.averageSessionPrice)}
            subtitle={`${m.totalSessions} sessions`}
            icon={Activity}
          />
        </div>

        {/* Revenue breakdown + quick actions */}
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-3 rounded-2xl border border-gray-100 bg-white p-6">
            <h3 className="text-sm font-semibold text-gray-900 mb-5">Revenue Breakdown</h3>
            <div className="space-y-4">
              <RevenueBar label="Sessions" amount={m.sessionsRevenue} total={totalBreakdown} color="#2b5069" />
              <RevenueBar label="Packages" amount={m.packagesRevenue} total={totalBreakdown} color="#4a8ab5" />
              <RevenueBar label="Subscriptions" amount={m.subscriptionsRevenue} total={totalBreakdown} color="#7bc4a8" />
            </div>
            <div className="mt-5 pt-4 border-t border-gray-50 flex justify-between text-sm">
              <span className="text-gray-500">Total</span>
              <span className="font-semibold text-gray-900">{euro(totalBreakdown)}</span>
            </div>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-gray-100 bg-white p-6 flex flex-col">
            <h3 className="text-sm font-semibold text-gray-900 mb-4">Quick Actions</h3>
            <div className="grid grid-cols-2 gap-2 flex-1">
              <button
                className="flex flex-col items-center justify-center gap-2 rounded-xl border border-gray-100 p-4 text-xs font-medium text-gray-600 hover:bg-brand-primary/5 hover:border-brand-primary/20 transition-colors"
                onClick={() => setActiveTab('subscriptions')}
              >
                <Plus className="h-5 w-5 text-brand-primary" />
                New Plan
              </button>
              <button
                className="flex flex-col items-center justify-center gap-2 rounded-xl border border-gray-100 p-4 text-xs font-medium text-gray-600 hover:bg-brand-primary/5 hover:border-brand-primary/20 transition-colors"
                onClick={() => setActiveTab('packages')}
              >
                <Package className="h-5 w-5 text-brand-primary" />
                New Package
              </button>
              <button className="flex flex-col items-center justify-center gap-2 rounded-xl border border-gray-100 p-4 text-xs font-medium text-gray-600 hover:bg-brand-primary/5 hover:border-brand-primary/20 transition-colors" onClick={exportEarnings}>
                <FileText className="h-5 w-5 text-brand-primary" />
                Export
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // TAB: PAYMENTS
  // ============================================================================

  const paymentsTab = () => {
    const statusStyles: Record<string, string> = {
      COMPLETED: 'bg-emerald-50 text-emerald-700',
      PENDING: 'bg-amber-50 text-amber-700',
      FAILED: 'bg-red-50 text-red-700',
      REFUNDED: 'bg-blue-50 text-blue-700',
    };
    const statusLabels: Record<string, string> = {
      COMPLETED: 'Paid',
      PENDING: 'Pending',
      FAILED: 'Failed',
      REFUNDED: 'Refunded',
      PARTIALLY_REFUNDED: 'Partly refunded',
    };
    const wanted = paymentFilters.search.trim().toLowerCase();
    const shown = paymentHistory.filter(p => `${p.description} ${p.clientName}`.toLowerCase().includes(wanted));
    const statusIcons: Record<string, React.ReactNode> = {
      COMPLETED: <CheckCircle className="h-4 w-4 text-emerald-500" />,
      PENDING: <Clock className="h-4 w-4 text-amber-500" />,
      FAILED: <AlertCircle className="h-4 w-4 text-red-500" />,
      REFUNDED: <RefreshCw className="h-4 w-4 text-blue-500" />,
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Payment History</h3>
            <p className="text-sm text-gray-500">Track all incoming payments</p>
          </div>
          <Button variant="outline" size="sm" onClick={exportEarnings}>
            <Download className="h-4 w-4 mr-2" /> Export
          </Button>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="Search payments..."
            className="flex-1"
            value={paymentFilters.search}
            onChange={e => setPaymentFilters(p => ({ ...p, search: e.target.value }))}
          />
          <Select value={paymentFilters.status} onValueChange={v => setPaymentFilters(p => ({ ...p, status: v }))}>
            <SelectTrigger className="w-32"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="COMPLETED">Paid</SelectItem>
              <SelectItem value="PENDING">Pending</SelectItem>
              <SelectItem value="FAILED">Failed</SelectItem>
              <SelectItem value="REFUNDED">Refunded</SelectItem>
            </SelectContent>
          </Select>
          <Select value={paymentFilters.type} onValueChange={v => setPaymentFilters(p => ({ ...p, type: v }))}>
            <SelectTrigger className="w-36"><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              <SelectItem value="session">Session</SelectItem>
              <SelectItem value="package">Package</SelectItem>
              <SelectItem value="subscription">Subscription</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Payment list */}
        <div className="rounded-2xl border border-gray-100 bg-white divide-y divide-gray-50 overflow-hidden">
          {shown.length === 0 ? (
            <div className="p-12 text-center">
              <CreditCard className="h-10 w-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500 text-sm">No payments found</p>
            </div>
          ) : (
            shown.map(p => (
              <div key={p.id} className="flex items-center justify-between px-5 py-4 hover:bg-gray-50/50 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  {statusIcons[p.status] || statusIcons.PENDING}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{p.description}</p>
                    <p className="text-xs text-muted-foreground">{p.clientName} &middot; {p.type.toLowerCase()}</p>
                  </div>
                </div>
                <div className="text-right shrink-0 ml-4">
                  <p className="text-sm font-semibold text-gray-900">{euro(p.amount)}</p>
                  <div className="flex items-center gap-2 justify-end mt-0.5">
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${statusStyles[p.status] || 'bg-gray-50 text-gray-500'}`}>
                      {statusLabels[p.status] || p.status}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  // ============================================================================
  // TAB: ANALYTICS
  // ============================================================================

  const analyticsTab = () => {
    if (!dashboardData) {
      return (
        <div className="text-center py-16 text-muted-foreground">
          <BarChart3 className="h-10 w-10 mx-auto mb-3 text-gray-300" />
          <p className="text-sm">Analytics will appear once you start receiving payments.</p>
        </div>
      );
    }

    const a = dashboardData.paymentAnalytics;
    const successRate = a.totalPayments > 0 ? ((a.successfulPayments / a.totalPayments) * 100) : 0;

    return (
      <div className="space-y-6">
        {/* Summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 text-center">
            <p className="text-2xl font-bold text-gray-900">{a.totalPayments}</p>
            <p className="text-xs text-gray-500 mt-1">Total Payments</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 text-center">
            <p className="text-2xl font-bold text-emerald-600">{a.successfulPayments}</p>
            <p className="text-xs text-gray-500 mt-1">Successful</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 text-center">
            <p className="text-2xl font-bold text-red-500">{a.failedPayments}</p>
            <p className="text-xs text-gray-500 mt-1">Failed</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-5 text-center">
            <p className="text-2xl font-bold text-blue-500">{a.refundedPayments}</p>
            <p className="text-xs text-gray-500 mt-1">Refunded</p>
          </div>
        </div>

        {/* Success rate + average */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-gray-100 bg-white p-6">
            <h4 className="text-sm font-semibold text-gray-900 mb-4">Success Rate</h4>
            <div className="flex items-end gap-3">
              <span className="text-4xl font-bold text-emerald-600">{successRate.toFixed(1)}%</span>
              <span className="text-sm text-muted-foreground mb-1">of payments succeed</span>
            </div>
            <div className="mt-4 h-3 rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${successRate}%` }} />
            </div>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-6">
            <h4 className="text-sm font-semibold text-gray-900 mb-4">Average Payment</h4>
            <div className="flex items-end gap-3">
              <span className="text-4xl font-bold text-gray-900">{euro(a.averagePaymentAmount)}</span>
              <span className="text-sm text-muted-foreground mb-1">per transaction</span>
            </div>
          </div>
        </div>

        {/* Monthly trends */}
        {a.monthlyTrends.length > 0 && (
          <div className="rounded-2xl border border-gray-100 bg-white p-6">
            <h4 className="text-sm font-semibold text-gray-900 mb-4">Monthly Trends</h4>
            <div className="flex items-end gap-1 h-32">
              {(() => {
                const max = Math.max(...a.monthlyTrends.map(t => t.revenue), 1);
                return a.monthlyTrends.map((t, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t bg-brand-primary/80 hover:bg-brand-primary transition-colors min-h-[2px]"
                      style={{ height: `${(t.revenue / max) * 100}%` }}
                      title={`${t.month}: ${euro(t.revenue)}`}
                    />
                    <span className="text-[9px] text-muted-foreground truncate w-full text-center">{t.month}</span>
                  </div>
                ));
              })()}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // MAIN RENDER
  // ============================================================================

  if (loading && !dashboardData && !connectStatus) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="h-6 w-6 animate-spin text-brand-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Connect Banner */}
      <ConnectBanner status={connectStatus} onRefresh={fetchConnectStatus} />

      {/* Header + period selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Business</h1>
          <p className="text-sm text-gray-500">Manage revenue, subscriptions, and packages</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="quarter">This Quarter</SelectItem>
              <SelectItem value="year">This Year</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" aria-label="Refresh" onClick={() => { fetchDashboardData(); fetchConnectStatus(); }}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-gray-100/80 p-1 rounded-xl">
          <TabsTrigger value="overview" className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-sm">Overview</TabsTrigger>
          <TabsTrigger value="subscriptions" className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-sm">Plans</TabsTrigger>
          <TabsTrigger value="packages" className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-sm">Packages</TabsTrigger>
          <TabsTrigger value="payments" className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-sm">Payments</TabsTrigger>
          <TabsTrigger value="analytics" className="rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-sm">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">{overviewTab()}</TabsContent>
        <TabsContent value="subscriptions" className="mt-6"><PlansTab plans={dashboardData?.subscriptions || []} onChanged={fetchDashboardData} /></TabsContent>
        <TabsContent value="packages" className="mt-6"><PackagesTab packages={dashboardData?.packages || []} onChanged={fetchDashboardData} /></TabsContent>
        <TabsContent value="payments" className="mt-6">{paymentsTab()}</TabsContent>
        <TabsContent value="analytics" className="mt-6">{analyticsTab()}</TabsContent>
      </Tabs>
    </div>
  );
}
