import React, { useRef, useState } from 'react';
import { MessageSquareText, RotateCcw, Plus } from 'lucide-react';
import { BranchMessageTemplateKey, BranchMessageTemplates } from '../types';
import {
  ALL_MESSAGE_FIELDS,
  CustomerMsgLang,
  DEFAULT_MESSAGE_TEMPLATES,
  MESSAGE_CASE_LIST,
  estimateSmsSegmentInfo,
  formatCustomerMessage
} from '../utils/customerMessaging';

interface BranchMessageTemplateEditorProps {
  value: BranchMessageTemplates;
  onChange: (next: BranchMessageTemplates) => void;
  applyToAllBranches: boolean;
  onToggleApplyToAllBranches: (val: boolean) => void;
  branchName?: string;
  branchPhone?: string;
  branchCount?: number;
}

export const BranchMessageTemplateEditor: React.FC<BranchMessageTemplateEditorProps> = ({
  value,
  onChange,
  applyToAllBranches,
  onToggleApplyToAllBranches,
  branchName,
  branchPhone,
  branchCount = 1
}) => {
  const [activeCase, setActiveCase] = useState<BranchMessageTemplateKey>('RECEIPT');
  const [activeLang, setActiveLang] = useState<CustomerMsgLang>('EN');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeMeta =
    MESSAGE_CASE_LIST.find((c) => c.key === activeCase) || MESSAGE_CASE_LIST[0];
  const savedVal = value?.[activeCase]?.[activeLang] || '';
  const isCustom = savedVal.trim().length > 0;
  const effectiveText = isCustom ? savedVal : DEFAULT_MESSAGE_TEMPLATES[activeCase][activeLang];

  const previewMsg = formatCustomerMessage(
    activeCase,
    activeLang,
    {
      ...activeMeta.samplePayload,
      branchName: branchName || activeMeta.samplePayload.branchName,
      branchPhone: branchPhone || activeMeta.samplePayload.branchPhone
    },
    value
  );
  const segInfo = estimateSmsSegmentInfo(previewMsg);

  const setTemplateValue = (nextText: string) => {
    onChange({
      ...value,
      [activeCase]: {
        ...(value?.[activeCase] || { EN: '', TA: '' }),
        [activeLang]: nextText
      }
    });
  };

  const handleInsertField = (token: string) => {
    const snippet = `{{${token}}}`;
    const el = textareaRef.current;
    const baseText = isCustom ? savedVal : effectiveText;
    if (!el) {
      setTemplateValue(`${baseText}${baseText && !baseText.endsWith(' ') ? ' ' : ''}${snippet}`);
      return;
    }
    const start = typeof el.selectionStart === 'number' ? el.selectionStart : baseText.length;
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : baseText.length;
    const before = baseText.slice(0, start);
    const after = baseText.slice(end);
    const updated = `${before}${snippet}${after}`;
    setTemplateValue(updated);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const cursor = start + snippet.length;
        textareaRef.current.setSelectionRange(cursor, cursor);
      }
    });
  };

  return (
    <div className="p-3.5 rounded-xl bg-[#fbf7f0] dark:bg-[#19110b] border border-[#ded3be] dark:border-[#442a1b] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <div>
            <div className="text-[11px] font-black text-amber-950 dark:text-amber-200 uppercase tracking-wide">
              SMS & WhatsApp Message Layouts (Stored in DB)
            </div>
            <p className="text-[10px] text-stone-500 dark:text-stone-400">
              Select a scenario & language, tap field chips to insert dynamically, and preview the exact message.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-1 bg-white dark:bg-[#251b14] p-0.5 rounded-lg border border-[#ded3be] dark:border-[#442a1b]">
          {(['EN', 'TA'] as const).map((lng) => (
            <button
              key={lng}
              type="button"
              onClick={() => setActiveLang(lng)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                activeLang === lng
                  ? 'bg-[#251b14] dark:bg-amber-600 text-amber-300 dark:text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-[#322217]'
              }`}
            >
              {lng === 'EN' ? 'English' : 'தமிழ்'}
            </button>
          ))}
        </div>
      </div>

      {/* Case Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {MESSAGE_CASE_LIST.map((item) => {
          const hasCustom = Boolean(
            (value?.[item.key]?.EN || '').trim() || (value?.[item.key]?.TA || '').trim()
          );
          const isSelected = activeCase === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveCase(item.key)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer inline-flex items-center gap-1 ${
                isSelected
                  ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                  : 'bg-white dark:bg-[#241911] text-stone-700 dark:text-stone-300 border-[#ded3be] dark:border-[#442a1b] hover:bg-amber-50 dark:hover:bg-[#322217]'
              }`}
            >
              <span>{item.shortLabel}</span>
              {hasCustom && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-200' : 'bg-emerald-500'}`}
                  title="Custom template saved"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="text-[11px] font-semibold text-stone-600 dark:text-stone-300 bg-white/80 dark:bg-[#241911] px-2.5 py-1.5 rounded-lg border border-[#ece3d4] dark:border-[#442a1b] flex items-center justify-between gap-2">
        <span>
          <strong className="text-stone-900 dark:text-amber-200">{activeMeta.label}:</strong> {activeMeta.description}
        </span>
        {isCustom ? (
          <button
            type="button"
            onClick={() => setTemplateValue('')}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold shrink-0 cursor-pointer"
            title="Clear custom text and revert to built-in default"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Default</span>
          </button>
        ) : (
          <span className="text-[10px] font-bold text-stone-400 dark:text-stone-500 shrink-0">
            Using Built-in Default
          </span>
        )}
      </div>

      {/* Clickable Dynamic Field Chips */}
      <div className="space-y-1">
        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 block">
          Click Fields to Insert into Message:
        </span>
        <div className="flex flex-wrap gap-1">
          {ALL_MESSAGE_FIELDS.map((fld) => {
            const isRecommended = activeMeta.recommendedFields.includes(fld.token);
            return (
              <button
                key={fld.token}
                type="button"
                onClick={() => handleInsertField(fld.token)}
                title={`${fld.label}: ${fld.hint}`}
                className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer ${
                  isRecommended
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-100'
                    : 'bg-white dark:bg-[#241911] text-stone-600 dark:text-stone-300 border-stone-200 dark:border-[#442a1b] hover:bg-stone-100'
                }`}
              >
                <Plus className="w-2.5 h-2.5 opacity-70" />
                <span>{fld.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Template Textarea */}
      <div>
        <textarea
          ref={textareaRef}
          rows={3}
          value={effectiveText}
          onChange={(e) => setTemplateValue(e.target.value)}
          placeholder="Type message layout or tap field buttons above..."
          className="w-full px-3 py-2 bg-white dark:bg-[#120c08] border border-[#ded3be] dark:border-[#442a1b] rounded-lg font-medium text-xs text-slate-900 dark:text-stone-100 focus:outline-none focus:border-amber-600"
        />
      </div>

      {/* Live Preview */}
      <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 space-y-1">
        <div className="flex items-center justify-between text-[10px] font-bold text-emerald-900 dark:text-emerald-300">
          <span>LIVE PREVIEW ({activeLang === 'EN' ? 'English' : 'தமிழ்'})</span>
          <span className="font-mono text-stone-600 dark:text-stone-400">
            {segInfo.chars} chars • {segInfo.segments} {segInfo.isUnicode ? 'Unicode' : 'GSM'} SMS part{segInfo.segments === 1 ? '' : 's'}
          </span>
        </div>
        <p className="text-xs text-slate-800 dark:text-stone-200 whitespace-pre-wrap break-words leading-relaxed">
          {previewMsg || '—'}
        </p>
      </div>

      {branchCount > 1 && (
        <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-100/70 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-950 dark:text-amber-200 cursor-pointer text-[11px] font-bold">
          <input
            type="checkbox"
            checked={applyToAllBranches}
            onChange={(e) => onToggleApplyToAllBranches(e.target.checked)}
            className="rounded accent-amber-600 w-4 h-4 cursor-pointer"
          />
          <span>Apply these SMS &amp; WhatsApp message templates to ALL {branchCount} active branches</span>
        </label>
      )}
    </div>
  );
};
