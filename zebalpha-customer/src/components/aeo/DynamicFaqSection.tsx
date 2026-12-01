import React from "react";
import { HelpCircle, ChevronDown } from "lucide-react";
import { FaqItem } from "@/lib/aeo-geo/types";

interface DynamicFaqSectionProps {
  title?: string;
  subtitle?: string;
  faqs: FaqItem[];
  className?: string;
}

/**
 * Crawlable FAQ Component using native semantic HTML (<details>/<summary>).
 * Googlebot and AI crawlers can index all questions and answers directly from the initial HTML.
 */
export function DynamicFaqSection({
  title = "Frequently Asked Questions",
  subtitle = "Direct answers to common questions about materials, sizing, delivery & care",
  faqs,
  className = "",
}: DynamicFaqSectionProps) {
  if (!faqs || faqs.length === 0) return null;

  return (
    <section
      aria-label="Frequently Asked Questions"
      className={`rounded-3xl border border-[#DCEBFF] bg-white p-5 sm:p-8 shadow-[0_10px_30px_rgba(15,23,42,0.06)] ${className}`}
    >
      <div className="flex items-start sm:items-center gap-3 mb-5 sm:mb-6">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1A63F5] shadow-sm">
          <HelpCircle className="h-4 w-4 stroke-[2.5]" />
        </div>
        <div>
          <h2 className="text-lg sm:text-2xl font-black text-[#111827] tracking-tight leading-snug">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#4B5563] font-medium mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {faqs.map((faq, index) => (
          <details
            key={index}
            className="group rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-all hover:border-[#93C5FD] open:border-[#93C5FD] open:bg-[#F0F9FF]"
          >
            <summary className="flex cursor-pointer items-center justify-between gap-4 font-bold text-[#111827] text-sm sm:text-base select-none list-none [&::-webkit-details-marker]:hidden">
              <span className="flex items-start sm:items-center gap-2.5 text-[#111827]">
                <span className="text-xs font-black text-[#1A63F5] pt-0.5 sm:pt-0 shrink-0">
                  Q{index + 1}.
                </span>
                <span className="text-[#111827] font-bold leading-snug">{faq.question}</span>
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[#111827] transition-transform duration-300 group-open:rotate-180" />
            </summary>
            <div className="mt-3 pl-6 pr-2 text-xs sm:text-sm leading-relaxed text-[#1F2937] font-medium border-t border-[#E2E8F0] pt-3">
              {faq.answer}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
