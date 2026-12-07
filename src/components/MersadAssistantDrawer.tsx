import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, Check, Loader2, Send, X } from 'lucide-react';
import { apiPost } from '../services/apiClient.ts';
import type { AssistantActionPlan, BusinessLead, Language } from '../types/mersad.ts';

interface MersadAssistantDrawerProps {
  open: boolean;
  lang: Language;
  leads: BusinessLead[];
  onClose: () => void;
  onApplyLeadFilter: (filters: AssistantActionPlan['filters']) => void;
  onStartDiscoveryPreset: (filters: AssistantActionPlan['filters']) => void;
  onNavigateIntelligence: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  plan?: AssistantActionPlan;
}

export const MersadAssistantDrawer: React.FC<MersadAssistantDrawerProps> = ({
  open,
  lang,
  leads,
  onClose,
  onApplyLeadFilter,
  onStartDiscoveryPreset,
  onNavigateIntelligence,
}) => {
  const isAr = lang === 'ar';
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingConfirmPlan, setPendingConfirmPlan] = useState<AssistantActionPlan | null>(null);

  const statsSummary = useMemo(() => {
    const active = leads.filter((l) => l.leadStatus !== 'Archived');
    const oneWeekAgoSec = Math.floor(Date.now() / 1000) - 7 * 86400;
    return {
      totalLeads: active.length,
      newLeads: active.filter((l) => l.leadStatus === 'New').length,
      unverifiedLeads: active.filter((l) => l.verificationStatus === 'unverified').length,
      discoveredThisWeek: active.filter(
        (l) => ((l.createdAt as { seconds?: number } | undefined)?.seconds || 0) >= oneWeekAgoSec
      ).length,
      withoutWebsite: active.filter(
        (l) => l.websiteStatus === 'no_website' || l.websiteStatus === 'social_only'
      ).length,
    };
  }, [leads]);

  const quickPrompts = isAr
    ? [
        'اعرض عيادات الأسنان في القاهرة بدون موقع إلكتروني',
        'كم عدد العملاء الجدد غير الموثقين هذا الأسبوع؟',
        'ابحث عن شركات عقارات في الإسكندرية تحتاج موقعًا',
        'حلل العملاء الجدد بالذكاء الاصطناعي',
      ]
    : [
        'Show dental clinics in Cairo without a website',
        'How many new unverified leads were discovered this week?',
        'Search real estate offices in Alexandria',
        'Analyze new leads with Gemini',
      ];

  const sendCommand = async (text: string) => {
    const clean = text.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setPendingConfirmPlan(null);

    try {
      const res = await apiPost<{ plan: AssistantActionPlan }>('/api/ai/assistant', {
        message: clean,
        lang,
        statsSummary,
      });
      const plan = res.plan;

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: plan.explanation,
          plan,
        },
      ]);

      if (plan.requiresConfirmation || plan.intent === 'analyze_new_leads') {
        setPendingConfirmPlan(plan);
      } else if (plan.intent === 'filter_leads') {
        onApplyLeadFilter(plan.filters);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : isAr
                ? 'تعذر معالجة الأمر حاليًا.'
                : 'Unable to process command.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPlan = (plan: AssistantActionPlan) => {
    setPendingConfirmPlan(null);
    if (plan.intent === 'analyze_new_leads') {
      onNavigateIntelligence();
      onClose();
      return;
    }
    if (plan.intent === 'search_leads') {
      onStartDiscoveryPreset(plan.filters);
      onClose();
      return;
    }
    onApplyLeadFilter(plan.filters);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
        >
          <motion.div
            initial={{ x: isAr ? -360 : 360 }}
            animate={{ x: 0 }}
            exit={{ x: isAr ? -360 : 360 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md bg-[var(--bg-secondary)] border-s border-[var(--border-hairline)] h-full flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="h-14 px-4 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--volt)] flex items-center justify-center text-[var(--volt-ink)] shadow-sm">
                  <Bot className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    {isAr ? 'مساعد مِرْصَاد' : 'MERSAD AI'}
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {isAr ? 'أوامر بحث وفلترة فورية' : 'Instant query & filter assistant'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Grounding Snapshot */}
            <div className="px-4 py-2.5 bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] flex items-center justify-between text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
              <span>
                {isAr ? 'الإجمالي:' : 'Total:'} {statsSummary.totalLeads}
              </span>
              <span>
                {isAr ? 'بدون موقع:' : 'No site:'} {statsSummary.withoutWebsite}
              </span>
              <span>
                {isAr ? 'غير موثق:' : 'Unverified:'} {statsSummary.unverifiedLeads}
              </span>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {isAr ? 'أوامر سريعة:' : 'Quick commands:'}
                  </p>
                  <div className="space-y-2">
                    {quickPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendCommand(prompt)}
                        className="w-full text-start px-4 py-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-xl p-3.5 text-xs leading-relaxed space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] ms-8'
                      : 'bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] me-4'
                  }`}
                >
                  <p>{msg.text}</p>
                  {msg.plan && msg.plan.intent === 'search_leads' && !msg.plan.requiresConfirmation && (
                    <button
                      type="button"
                      onClick={() => {
                        onStartDiscoveryPreset(msg.plan!.filters);
                        onClose();
                      }}
                      className="h-8 inline-flex items-center gap-1.5 px-4 rounded-lg mersad-btn-volt font-bold"
                    >
                      {isAr ? 'فتح محرك الاكتشاف بهذا النطاق' : 'Open Discovery Engine with Scope'}
                    </button>
                  )}
                  {msg.plan && msg.plan.intent === 'filter_leads' && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyLeadFilter(msg.plan!.filters);
                        onClose();
                      }}
                      className="h-8 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] font-bold"
                    >
                      {isAr ? 'عرض النتائج المفلترة' : 'View Filtered Leads'}
                    </button>
                  )}
                </div>
              ))}

              {pendingConfirmPlan && (
                <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 space-y-2.5 text-xs">
                  <p className="text-[var(--status-warning)] font-semibold">
                    {pendingConfirmPlan.confirmationPrompt ||
                      (isAr
                        ? 'هل تؤكد تنفيذ هذا الإجراء على البيانات؟'
                        : 'Please confirm executing this batch action.')}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleConfirmPlan(pendingConfirmPlan)}
                      className="h-8 inline-flex items-center gap-1 px-4 rounded-lg bg-[var(--status-success)] text-white font-bold"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isAr ? 'تأكيد والمتابعة' : 'Confirm & Proceed'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingConfirmPlan(null)}
                      className="h-8 px-4 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] font-medium"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                </div>
              )}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[var(--accent-text)]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isAr ? 'جارٍ تحليل الأمر...' : 'Interpreting command...'}</span>
                </div>
              )}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendCommand(input);
              }}
              className="p-3 border-t border-[var(--border-hairline)] flex items-center gap-2 bg-[var(--bg-secondary)]"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  isAr ? 'اكتب أمرًا بالعربية أو الإنجليزية...' : 'Type a command in Arabic or English...'
                }
                className="flex-1 h-10 px-4 rounded-lg mersad-input text-xs"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="h-10 w-10 rounded-lg mersad-btn-volt flex items-center justify-center disabled:opacity-40 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
