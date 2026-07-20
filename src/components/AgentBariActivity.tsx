'use client';

import { useState } from 'react';

type Activity = {
  icon: string;
  text: string;
  detail?: string;
};

type Props = {
  source: string | null;
  confidence: string | null;
  sourceUrls: string[];
  hasListing: boolean;
  keyTagsCount: number;
  bulletCount: number;
};

export default function AgentBariActivity({
  source, confidence, sourceUrls, hasListing, keyTagsCount, bulletCount,
}: Props) {
  const [open, setOpen] = useState(false);

  const activities: Activity[] = [];

  // Source of product data
  if (source === 'off') {
    activities.push({
      icon: '📗',
      text: 'Found this product in Open Food Facts',
      detail: sourceUrls[0],
    });
  } else if (source === 'go-upc') {
    activities.push({
      icon: '📘',
      text: 'Found this product via barcode database (Go-UPC)',
    });
  } else if (source === 'llm') {
    activities.push({
      icon: '🌐',
      text: `Searched the web (confidence: ${confidence ?? 'unknown'})`,
      detail: sourceUrls[0],
    });
  } else {
    activities.push({
      icon: '✍️',
      text: 'Started from your manual entry',
    });
  }

  // Extraction
  activities.push({
    icon: '🏷️',
    text: `Extracted brand, category, pack size${
      keyTagsCount > 0
        ? ` and ${keyTagsCount} tag${keyTagsCount === 1 ? '' : 's'}`
        : ''
    }`,
  });

  // Listing draft
  if (hasListing) {
    activities.push({
      icon: '📝',
      text: `Drafted your listing — title, ${bulletCount} bullets, search tags, and 2 consumer tags`,
    });
  }

  // Waiting on user
  activities.push({
    icon: '👉',
    text: 'Waiting for your review',
  });

  return (
    <div className="border border-blue-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-4 py-3 bg-blue-50/60 hover:bg-blue-50 transition"
        type="button"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
            B
          </div>
          <div className="text-left">
            <div className="text-sm font-semibold text-blue-900">
              {open ? "Bari's work" : `Bari finished · ${activities.length} steps`}
            </div>
            {!open && (
              <div className="text-xs text-blue-700">
                Tap to see what it did
              </div>
            )}
          </div>
        </div>
        <div className="text-blue-600 text-lg leading-none">
          {open ? '−' : '+'}
        </div>
      </button>
      {open && (
        <div className="px-4 py-3 space-y-2 bg-white">
          {activities.map((a, i) => (
            <div key={i} className="flex items-start gap-3 text-sm">
              <div className="text-lg leading-none pt-0.5">{a.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="text-gray-800">{a.text}</div>
                {a.detail && (
                  <a
                    href={a.detail}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:underline break-all"
                  >
                    {a.detail}
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
