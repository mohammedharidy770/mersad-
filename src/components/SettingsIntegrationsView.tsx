import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { apiPost } from '../services/apiClient.ts';
import type { AuditLog, IntegrationStatusItem, Language } from '../types/mersad.ts';

interface SettingsIntegrationsViewProps {
  lang: Language;
  integrations: IntegrationStatusItem[];
  customCategories: string[];
  auditLogs: AuditLog[];
  onChangeLang: (lang: Language) => void;
  onRefreshIntegrations: () => Promise<void>;
  onUpdateCustomCategories: (categories: string[]) => Promise<void>;
}

export const SettingsIntegrationsView: React.FC<SettingsIntegrationsViewProps> = ({
  lang,
  integrations,
  customCategories,
  auditLogs,
  onChangeLang,
  onRefreshIntegrations,
  onUpdateCustomCategories,
}) => {
  const isAr = lang === 'ar';
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; testedAt: string }>
  >({});
  const [newCategory, setNewCategory] = useState('');
  const [savingCategories, setSavingCategories] = useState(false);

  const handleTestIntegration = async (id: string) => {
    setTestingId(id);
    try {
      const res = await apiPost<{ ok: boolean; testedAt: string; message: string }>(
        `/api/integrations/test/${id}`,
        {}
      );
      setTestResults((prev) => ({
        ...prev,
        [id]: { ok: res.ok, message: res.message, testedAt: res.testedAt },
      }));
      await onRefreshIntegrations();
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [id]: {
          ok: false,
          message: err instanceof Error ? err.message : 'Test failed',
          testedAt: new Date().toISOString(),
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategory.trim();
    if (!clean || customCategories.includes(clean)) return;
    setSavingCategories(true);
    try {
      await onUpdateCustomCategories([...customCategories, clean]);
      setNewCategory('');
    } finally {
      setSavingCategories(false);
    }
  };

  const handleRemoveCategory = async (cat: string) => {
    setSavingCategories(true);
    try {
      await onUpdateCustomCategories(customCategories.filter((c) => c !== cat));
    } finally {
      setSavingCategories(false);
    }
  };

  const handleTestAllIntegrations = async () => {
    setTestingAll(true);
    try {
      for (const item of integrations) {
        setTestingId(item.id);
        try {
          const res = await apiPost<{ ok: boolean; testedAt: string; message: string }>(
            `/api/integrations/test/${item.id}`,
            {}
          );
          setTestResults((prev) => ({
            ...prev,
            [item.id]: { ok: res.ok, message: res.message, testedAt: res.testedAt },
          }));
        } catch (err) {
          setTestResults((prev) => ({
            ...prev,
            [item.id]: {
              ok: false,
              message: err instanceof Error ? err.message : 'Test failed',
              testedAt: new Date().toISOString(),
            },
          }));
        }
      }
      await onRefreshIntegrations();
    } finally {
      setTestingId(null);
      setTestingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {isAr ? 'الإعدادات والتكاملات' : 'Settings & Integrations'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={testingAll}
            onClick={handleTestAllIntegrations}
            className="h-10 inline-flex items-center gap-2 px-5 rounded-lg mersad-btn-volt text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {testingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            <span>{isAr ? 'فحص الكل' : 'Test All'}</span>
          </button>
          <button
            type="button"
            onClick={() => onRefreshIntegrations()}
            className="h-10 inline-flex items-center gap-2 px-4 rounded-lg mersad-card text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Live Integrations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {integrations.map((item) => {
          const result = testResults[item.id];
          const isTesting = testingId === item.id;
          return (
            <div
              key={item.id}
              className="mersad-card rounded-xl p-6 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                      {isAr ? item.nameAr : item.nameEn}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                      {isAr ? item.descriptionAr : item.descriptionEn}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                      item.connected
                        ? 'text-[var(--status-success)]'
                        : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {item.connected ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {isAr ? item.statusLabelAr : item.statusLabelEn}
                  </span>
                </div>

                <div className="bg-[var(--bg-subtle)] rounded-lg p-3.5 text-[11px] text-[var(--text-secondary)] space-y-1 border border-[var(--border-hairline)]">
                  <p>{item.details}</p>
                  <p className="font-mono text-[var(--accent-text)]">
                    {isAr ? 'المتطلبات:' : 'Required:'} {item.requiredConfig.join(', ')}
                  </p>
                </div>

                {result && (
                  <div
                    className={`rounded-lg p-3 text-xs ${
                      result.ok
                        ? 'bg-emerald-500/10 border border-emerald-500/30 text-[var(--status-success)]'
                        : 'bg-rose-500/10 border border-rose-500/30 text-[var(--status-danger)]'
                    }`}
                  >
                    {result.message}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  disabled={isTesting}
                  onClick={() => handleTestIntegration(item.id)}
                  className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-bold text-[var(--accent-text)] hover:border-[var(--border-strong)] disabled:opacity-50 transition-colors"
                >
                  {isTesting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isAr ? 'اختبار الاتصال الحي' : 'Test Live Connection'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Preferences + Custom Categories + GitHub */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="mersad-card rounded-xl p-6 space-y-3">
          <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
            {isAr ? 'اللغة والاتجاه' : 'Language'}
          </h2>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => onChangeLang('ar')}
              className={`flex-1 h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                lang === 'ar'
                  ? 'bg-[var(--volt)] text-[var(--volt-ink)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
              }`}
            >
              العربية (RTL)
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`flex-1 h-9 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                lang === 'en'
                  ? 'bg-[var(--volt)] text-[var(--volt-ink)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
              }`}
            >
              English (LTR)
            </button>
          </div>
        </div>

        <div className="mersad-card rounded-xl p-6 space-y-3">
          <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
            {isAr ? 'تصنيفات مخصصة' : 'Custom Categories'}
          </h2>
          <form onSubmit={handleAddCategory} className="flex gap-2">
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder={isAr ? 'تصنيف جديد...' : 'New category...'}
              className="flex-1 h-9 px-3.5 rounded-lg mersad-input text-xs"
            />
            <button
              type="submit"
              disabled={savingCategories}
              className="h-9 px-4 rounded-lg mersad-btn-volt text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'إضافة' : 'Add'}</span>
            </button>
          </form>

          <div className="space-y-1.5 max-h-32 overflow-y-auto text-xs">
            {customCategories.length === 0 ? (
              <p className="text-[var(--text-secondary)]">
                {isAr ? 'بدون تصنيفات مخصصة.' : 'No custom categories.'}
              </p>
            ) : (
              customCategories.map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between px-3.5 py-2 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)]"
                >
                  <span className="text-[var(--text-primary)]">{cat}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCategory(cat)}
                    className="text-[var(--text-secondary)] hover:text-[var(--status-danger)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mersad-card rounded-xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-[var(--accent-text)]">
            <GitBranch className="w-4 h-4" />
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              {isAr ? 'مستودع GitHub' : 'GitHub Sync'}
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            {isAr
              ? 'متصل عبر شريط AI Studio للمزامنة المباشرة.'
              : 'Sync via AI Studio GitHub toolbar.'}
          </p>
          <p className="text-[11px] font-mono text-[var(--accent-text)]">
            mersad (private) · main
          </p>
        </div>
      </div>

      {/* Audit Log */}
      <div className="mersad-card rounded-xl p-6 space-y-3">
        <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
          {isAr ? 'سجل التدقيق' : 'Audit Log'}
        </h2>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            {isAr ? 'لا توجد عمليات مسجلة بعد.' : 'No audit entries recorded yet.'}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] max-h-64 overflow-y-auto text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                <div>
                  <span className="font-mono font-bold text-[var(--accent-text)]">
                    {log.action}
                  </span>
                  <p className="text-[var(--text-primary)] mt-0.5">{log.summary}</p>
                </div>
                <span className="font-mono text-[var(--text-secondary)] shrink-0">
                  {log.targetType}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
