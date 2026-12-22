'use client';

import { useState } from 'react';
import { CheckCircle, Edit, Package, Plus, Trash2, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { confirmAction, notify } from '@/lib/notify';
import { save as send } from '@/lib/save';

interface Plan {
  id: string;
  name: string;
  description?: string;
  price: number;
  interval: string;
  features: string[];
  activeSubscribers: number;
  status: string;
}

interface Pack {
  id: string;
  name: string;
  description?: string;
  price: number;
  sessionsIncluded: number;
  validityDays: number;
  features: string[];
  totalSold: number;
  totalRevenue: number;
  status: string;
}

const EMPTY_PLAN = { name: '', description: '', price: '', interval: 'monthly', features: [''] };
const EMPTY_PACKAGE = { name: '', description: '', price: '', sessionsIncluded: '', validityDays: '90', features: [] as string[] };

export const euro = (cents: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(cents / 100);

// 99.50 is 9950 cents
const toCents = (euros: string) => Math.round(parseFloat(euros) * 100);

async function saveOffer(body: object, existing: boolean): Promise<void> {
  const res = await fetch('/api/payments/trainer', {
    method: existing ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!data?.success) throw new Error(data?.error || 'This could not be saved. Please try again.');
}

export function PlansTab({ plans: subs, onChanged }: { plans: Plan[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_PLAN);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const startNew = () => { setEditing(null); setForm(EMPTY_PLAN); setOpen(true); };
  const startEdit = (plan: Plan) => {
    setEditing(plan.id);
    setForm({ name: plan.name, description: plan.description || '', price: String(plan.price / 100), interval: plan.interval, features: plan.features.length ? plan.features : [''] });
    setOpen(true);
  };

  const end = async (plan: Plan) => {
    const paying = plan.activeSubscribers;
    const sure = await confirmAction(
      `End "${plan.name}"? Nobody new can take it.${paying ? ` ${paying === 1 ? 'The athlete who pays' : `The ${paying} athletes who pay`} for it will be told, and keep${paying === 1 ? 's' : ''} it until the end of the period already paid.` : ''}`,
      { confirmLabel: 'End the plan', cancelLabel: 'Keep it' },
    );
    if (!sure) return;
    if (await send(`/api/payments/trainer?action=cancel-subscription&id=${encodeURIComponent(plan.id)}`, 'DELETE')) notify(`"${plan.name}" has ended.`, 'success');
    onChanged();
  };

  const save = async () => {
    setSaving(true);
    try {
      const features = form.features.filter(f => f.trim());
      const body = editing
        ? { action: 'update-subscription', id: editing, name: form.name, description: form.description, features }
        : { action: 'create-subscription', name: form.name, description: form.description, price: toCents(form.price), interval: form.interval, features };
      await saveOffer(body, Boolean(editing));
      setOpen(false);
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'This could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Subscription Plans</h3>
          <p className="text-sm text-gray-500">Recurring plans for your athletes</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <Button onClick={startNew}>
              <Plus className="h-4 w-4 mr-2" />
              Create Plan
            </Button>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editing ? 'Edit Subscription Plan' : 'Create Subscription Plan'}</DialogTitle>
              <DialogDescription>{editing ? 'The price and billing cycle stay as they are: for another price, create a new plan.' : 'Set up a recurring plan for your athletes'}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label htmlFor="offer-1">Plan Name</Label>
                <Input id="offer-1"
                  className="mt-1"
                  value={form.name}
                  onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Premium Training"
                />
              </div>
              <div>
                <Label htmlFor="offer-2">Description</Label>
                <Textarea id="offer-2"
                  className="mt-1"
                  value={form.description}
                  onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                  placeholder="Full training program with nutrition coaching"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="offer-3">Price (EUR)</Label>
                  <Input id="offer-3"
                    className="mt-1"
                    type="number"
                    step="0.01"
                    disabled={Boolean(editing)}
                    value={form.price}
                    onChange={e => setForm(p => ({ ...p, price: e.target.value }))}
                    placeholder="99"
                  />
                </div>
                <div>
                  <Label>Billing Cycle</Label>
                  <Select disabled={Boolean(editing)} value={form.interval} onValueChange={v => setForm(p => ({ ...p, interval: v }))}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="quarterly">Quarterly</SelectItem>
                      <SelectItem value="yearly">Yearly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Features</Label>
                <div className="mt-1 space-y-2">
                  {form.features.map((f, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        value={f}
                        onChange={e => setForm(p => ({ ...p, features: p.features.map((x, j) => j === i ? e.target.value : x) }))}
                        placeholder="Feature description"
                      />
                      {form.features.length > 1 && (
                        <Button variant="ghost" size="sm" aria-label="Remove feature" onClick={() => setForm(p => ({ ...p, features: p.features.filter((_, j) => j !== i) }))}>
                          <Trash2 className="h-4 w-4 text-gray-500" />
                        </Button>
                      )}
                    </div>
                  ))}
                  <Button variant="ghost" size="sm" className="text-brand-primary" onClick={() => setForm(p => ({ ...p, features: [...p.features, ''] }))}>
                    <Plus className="h-3 w-3 mr-1" /> Add feature
                  </Button>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{editing ? 'Save changes' : 'Create Plan'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {subs.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
          <Users className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 text-sm mb-4">No subscription plans yet</p>
          <Button variant="outline" onClick={startNew}>Create Your First Plan</Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {subs.map(sub => (
            <div key={sub.id} className="rounded-2xl border border-gray-100 bg-white p-6 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h4 className="font-semibold text-gray-900">{sub.name}</h4>
                  <p className="text-sm text-gray-500">{euro(sub.price)} / {sub.interval}</p>
                </div>
                <Badge className={sub.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-50 text-gray-600 border-gray-200'}>
                  {sub.status}
                </Badge>
              </div>
              {sub.features.length > 0 && (
                <ul className="space-y-1.5 mb-4">
                  {sub.features.map((f, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm text-gray-600">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center justify-between pt-4 border-t border-gray-50">
                <div className="flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-gray-400" />
                  <span className="text-sm font-medium text-gray-700">{sub.activeSubscribers}</span>
                  <span className="text-xs text-muted-foreground">subscribers</span>
                </div>
                <div className="flex gap-1">
                  {sub.status !== 'CANCELLED' && (
                    <Button variant="ghost" aria-label={`End ${sub.name}`} onClick={() => void end(sub)} className="text-gray-600 hover:text-red-700">End</Button>
                  )}
                  <Button variant="ghost" aria-label={`Edit ${sub.name}`} onClick={() => startEdit(sub)} className="text-gray-600 hover:text-brand-primary">
                    <Edit className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PackagesTab({ packages: pkgs, onChanged }: { packages: Pack[]; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_PACKAGE);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const startNew = () => { setEditing(null); setForm(EMPTY_PACKAGE); setOpen(true); };
  const startEdit = (pkg: Pack) => {
    setEditing(pkg.id);
    setForm({ name: pkg.name, description: pkg.description || '', price: String(pkg.price / 100), sessionsIncluded: String(pkg.sessionsIncluded), validityDays: String(pkg.validityDays), features: pkg.features });
    setOpen(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const features = form.features.filter(f => f.trim());
      const body = {
        ...(editing ? { action: 'update-package', id: editing } : { action: 'create-package' }),
        name: form.name,
        description: form.description,
        price: toCents(form.price),
        sessionsIncluded: parseInt(form.sessionsIncluded, 10),
        validityDays: parseInt(form.validityDays, 10),
        features,
      };
      await saveOffer(body, Boolean(editing));
      setOpen(false);
      onChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'This could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Training Packages</h3>
          <p className="text-sm text-gray-500">Bundle sessions into packages for your athletes</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <Button onClick={startNew}>
              <Plus className="h-4 w-4 mr-2" />
              Create Package
            </Button>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editing ? 'Edit Training Package' : 'Create Training Package'}</DialogTitle>
              <DialogDescription>Bundle sessions into a discounted package</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label htmlFor="offer-4">Package Name</Label>
                <Input id="offer-4" className="mt-1" value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="10-Session Package" />
              </div>
              <div>
                <Label htmlFor="offer-5">Description</Label>
                <Textarea id="offer-5" className="mt-1" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} placeholder="Perfect for committed athletes" />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="offer-6">Price (EUR)</Label>
                  <Input id="offer-6" className="mt-1" type="number" step="0.01" value={form.price} onChange={e => setForm(p => ({ ...p, price: e.target.value }))} placeholder="500" />
                </div>
                <div>
                  <Label htmlFor="offer-7">Sessions</Label>
                  <Input id="offer-7" className="mt-1" type="number" value={form.sessionsIncluded} onChange={e => setForm(p => ({ ...p, sessionsIncluded: e.target.value }))} placeholder="10" />
                </div>
                <div>
                  <Label htmlFor="offer-8">Valid (days)</Label>
                  <Input id="offer-8" className="mt-1" type="number" value={form.validityDays} onChange={e => setForm(p => ({ ...p, validityDays: e.target.value }))} placeholder="90" />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{editing ? 'Save changes' : 'Create Package'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {pkgs.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-gray-200 p-12 text-center">
          <Package className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 text-sm mb-4">No training packages yet</p>
          <Button variant="outline" onClick={startNew}>Create Your First Package</Button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {pkgs.map(pkg => {
            const perSession = pkg.sessionsIncluded > 0 ? euro(Math.round(pkg.price / pkg.sessionsIncluded)) : '-';
            return (
              <div key={pkg.id} className="rounded-2xl border border-gray-100 bg-white p-6 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="font-semibold text-gray-900">{pkg.name}</h4>
                    <p className="text-xs text-gray-500">{pkg.sessionsIncluded} sessions &middot; {pkg.validityDays} days</p>
                  </div>
                  <Badge className={pkg.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-50 text-gray-600 border-gray-200'}>
                    {pkg.status}
                  </Badge>
                </div>
                {pkg.description && <p className="text-sm text-gray-500 mb-4">{pkg.description}</p>}
                <div className="flex items-baseline gap-2 mb-4">
                  <span className="text-2xl font-bold text-gray-900">{euro(pkg.price)}</span>
                  <span className="text-xs text-muted-foreground">{perSession}/session</span>
                </div>
                <div className="grid grid-cols-2 gap-4 py-3 border-t border-gray-50">
                  <div>
                    <p className="text-xs text-muted-foreground">Sold</p>
                    <p className="text-sm font-semibold text-gray-900">{pkg.totalSold}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Revenue</p>
                    <p className="text-sm font-semibold text-gray-900">{euro(pkg.totalRevenue)}</p>
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  <Button variant="ghost" size="sm" onClick={() => startEdit(pkg)} className="text-gray-500 hover:text-brand-primary flex-1">
                    <Edit className="h-3.5 w-3.5 mr-1" /> Edit
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
