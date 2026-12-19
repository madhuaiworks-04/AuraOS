'use client';

import React, { useState } from 'react';
import { Bot, Send, Loader2 } from 'lucide-react';
import { AuthRequiredState } from '@/components/ui/AuthRequiredState';
import { useUser } from '@/lib/auth/UserContext';
import type { AiCfoAnswer } from '@/types/phase08';

const SAMPLE_QUESTIONS = [
  'How much profit did Aura Built make this month?',
  'How much revenue did we collect?',
  'Which client is most profitable?',
  'Which project is exceeding its budget?',
  'Where can we potentially save money?',
  'What is our expected expenditure next month?',
];

export default function AiCfoPage() {
  const { isAuthenticatedSession } = useUser();
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<AiCfoAnswer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function askQuestion(qText: string) {
    if (!qText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/finance/intelligence/ai-cfo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: qText }),
      });
      const d = (await res.json()) as AiCfoAnswer & { error?: string };
      if (!res.ok) throw new Error(d.error || 'Failed to query AI CFO.');
      setHistory((prev) => [d, ...prev]);
      setQuestion('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to answer question.');
    } finally {
      setLoading(false);
    }
  }

  if (!isAuthenticatedSession) return <AuthRequiredState />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#F4F6F8] flex items-center gap-2">
          <Bot className="w-6 h-6 text-[#F5822A]" />
          AI Business CFO
        </h1>
        <p className="text-sm text-[#9AA6B2] mt-1">
          Grounded deterministic financial assistant with transparent formulas, period scoping, and RBAC enforcement.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => void askQuestion(q)}
            className="px-3 py-1.5 rounded-lg border border-[#293442] bg-[#1D2733] hover:border-[#F5822A] text-xs text-[#F4F6F8]"
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askQuestion(question);
        }}
        className="flex gap-2"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about profit, collections, client margins, or recurring costs..."
          className="flex-1 rounded-xl border border-[#293442] bg-[#1D2733] px-4 py-2.5 text-sm text-[#F4F6F8]"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F5822A] hover:bg-[#E8731B] text-sm font-medium text-white disabled:opacity-50"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Ask CFO
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {history.map((item, idx) => (
          <div key={idx} className="rounded-xl border border-[#293442] bg-[#1D2733] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#F5822A]">{item.question}</span>
              <span className="px-2 py-0.5 rounded-full border border-[#293442] text-[#9AA6B2]">
                {item.valueClassification} · {item.reportingPeriod}
              </span>
            </div>
            <p className="text-sm text-[#F4F6F8] leading-relaxed">{item.answer}</p>
            <div className="rounded-lg bg-[#141B24] p-3 text-xs text-[#9AA6B2] space-y-1">
              <p>Calculation: {item.calculationExplanation}</p>
              <p>Sources: {item.dataSources.join(', ')}</p>
              <p>Engine: {item.aiProviderStatus}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
