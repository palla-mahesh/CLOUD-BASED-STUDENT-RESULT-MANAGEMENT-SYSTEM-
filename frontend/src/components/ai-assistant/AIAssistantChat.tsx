import React, { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../lib/api';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_PROMPTS = [
  'Analyze my current subject performance and predict areas needing extra focus before finals.',
  'Which Semester V subjects show the highest difficulty across Section 5CSE24?',
  'Suggest a 4-week study plan to improve external (SEE) scores in FLAT and Machine Learning.',
];

export default function AIAssistantChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Ask about your Semester V subjects, attendance correlation, backlog recovery strategy, or section performance trends. Note: AI insights are predictive estimates, not official examination results.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);

    try {
      const { data } = await api.post('/analytics/ai-chat', { message: trimmed });
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Gemini assistant failed to respond.';
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Error: ${msg}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="rounded-md border border-border bg-card flex flex-col h-[580px]">
      <div className="px-5 py-4 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <h3 className="font-display font-bold text-base">Academic Advisor Assistant (Gemini)</h3>
        </div>
        <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
          AI Estimate — Not an official examination result
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`max-w-3xl rounded-md p-3.5 text-sm leading-relaxed whitespace-pre-wrap ${
              m.role === 'user'
                ? 'ml-auto bg-primary text-primary-foreground'
                : 'mr-auto border border-border bg-muted/40 text-foreground'
            }`}
          >
            {m.text}
          </div>
        ))}
        {loading && (
          <div className="mr-auto max-w-md rounded-md border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
            Evaluating academic database records with Gemini...
          </div>
        )}
      </div>

      <div className="px-5 py-2.5 border-t border-border bg-muted/20 flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => sendMessage(p)}
            disabled={loading}
            className="text-xs px-2.5 py-1.5 rounded border border-border bg-card hover:bg-muted text-left truncate max-w-xs"
          >
            {p}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="p-4 border-t border-border flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about SGPA forecasts, subject risk, or study strategy..."
          className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0"
        >
          <Send className="h-4 w-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
