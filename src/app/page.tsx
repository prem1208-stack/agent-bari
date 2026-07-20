'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import ProductWorkspace from '@/components/ProductWorkspace';

type Stage = 'input' | 'name_prompt' | 'workspace';

// Realistic-feeling progress text. Cycled while we wait for generate-all.
const PROGRESS_STAGES = [
  'Bari is checking Open Food Facts…',
  'Searching Gulf retailers for extra info…',
  'Extracting product details…',
  'Drafting your listing…',
  'Almost ready for your review…',
];

// Sample UPCs that get good OFF hits — proves it works on first try.
const EXAMPLE_UPCS = [
  { upc: '3017624010701', label: 'Nutella 400g' },
  { upc: '5449000000996', label: 'Coca-Cola 330ml' },
  { upc: '7622210449283', label: 'Oreo Cookies' },
];

export default function HomePage() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>('input');
  const [upc, setUpc] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  // Progress text cycling while waiting
  const [progressIdx, setProgressIdx] = useState(0);
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  function startProgress() {
    setProgressIdx(0);
    if (progressTimer.current) clearInterval(progressTimer.current);
    progressTimer.current = setInterval(() => {
      setProgressIdx(i => Math.min(i + 1, PROGRESS_STAGES.length - 1));
    }, 4500);
  }
  function stopProgress() {
    if (progressTimer.current) {
      clearInterval(progressTimer.current);
      progressTimer.current = null;
    }
  }
  useEffect(() => () => stopProgress(), []);

  async function generate(payload: { upc?: string; product_name?: string }) {
    setLoading(true);
    setError(null);

    // Optimistic transition: jump to workspace immediately with skeleton
    setStage('workspace');
    setResult(null);
    startProgress();

    try {
      const res = await fetch('/api/generate-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error);
      if (data.needs_manual_name) {
        // Go back to ask for name
        stopProgress();
        setStage('name_prompt');
        return;
      }
      setResult(data);
    } catch (err: any) {
      setError(err.message);
      // Fall back to input on error so the user isn't stuck on a broken workspace
      setStage('input');
    } finally {
      stopProgress();
      setLoading(false);
    }
  }

  function startFromInput() {
    const u = upc.trim();
    const n = name.trim();
    if (u && n) generate({ upc: u, product_name: n });  // both filled → both sent
    else if (u) generate({ upc: u });
    else if (n) generate({ product_name: n });
  }

  return (
    <div className="max-w-3xl mx-auto p-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-2xl font-bold">New SKU</h1>
        <Link href="/catalog" className="text-blue-600 hover:underline text-sm">
          View Catalog →
        </Link>
      </div>

      {/* ---------- INPUT SCREEN ---------- */}
      {stage === 'input' && (
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold">
                B
              </div>
              <div>
                <div className="text-sm font-medium text-gray-900">Agent Bari</div>
                <div className="text-xs text-gray-500">Your catalog agent</div>
              </div>
            </div>
            <h2 className="text-3xl font-semibold tracking-tight mb-2">
              Agent Bari builds your catalog, one SKU at a time.
            </h2>
            <p className="text-gray-600">
              Give Bari a barcode or product name. It researches the product,
              drafts your listing, and helps you generate images — all for your review.
            </p>
          </div>

          <div className="space-y-4 bg-white border rounded-lg p-6 shadow-sm">
            <div>
              <label className="block text-sm font-medium mb-1">UPC / Barcode</label>
              <input className="inp" value={upc} onChange={e => setUpc(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && startFromInput()}
                placeholder="8-14 digit barcode" />
              <div className="flex flex-wrap gap-1.5 mt-2">
                <span className="text-xs text-gray-500 mr-1">Try:</span>
                {EXAMPLE_UPCS.map(ex => (
                  <button key={ex.upc} type="button"
                    onClick={() => setUpc(ex.upc)}
                    className="text-xs bg-gray-100 hover:bg-gray-200 px-2 py-0.5 rounded">
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 border-t border-gray-200" />
              <span className="text-xs text-gray-400">or</span>
              <div className="flex-1 border-t border-gray-200" />
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Product name</label>
              <input className="inp" value={name} onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && startFromInput()}
                placeholder='e.g. "Almarai Full Cream Milk 1L"' />
            </div>

            <button onClick={startFromInput}
              disabled={loading || (!upc.trim() && !name.trim())}
              className="w-full bg-blue-600 text-white py-3 rounded disabled:opacity-50 font-medium">
              Generate
            </button>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-sm">
              {error}
            </div>
          )}
        </div>
      )}

      {/* ---------- NAME PROMPT (UPC missed) ---------- */}
      {stage === 'name_prompt' && (
        <div className="space-y-4">
          <div className="bg-yellow-50 border border-yellow-200 px-3 py-2 rounded text-sm">
            Bari couldn't find UPC <strong>{upc}</strong>. Share the product name and it'll search the web.
          </div>
          <input className="inp" value={name} onChange={e => setName(e.target.value)} autoFocus
            onKeyDown={e => e.key === 'Enter' && name.trim().length >= 3 &&
              generate({ upc: upc.trim(), product_name: name.trim() })}
            placeholder="Product name" />
          <div className="flex gap-2">
            <button
              onClick={() => generate({ upc: upc.trim(), product_name: name.trim() })}
              disabled={loading || name.trim().length < 3}
              className="bg-blue-600 text-white px-4 py-2 rounded disabled:opacity-50">
              Generate
            </button>
            <button onClick={() => { setStage('input'); setError(null); }}
              className="px-4 py-2 border rounded">Cancel</button>
          </div>
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-sm">
              {error}
            </div>
          )}
        </div>
      )}

      {/* ---------- WORKSPACE (skeleton or real) ---------- */}
      {stage === 'workspace' && !result && (
        <SkeletonWorkspace progressText={PROGRESS_STAGES[progressIdx]} />
      )}
      {stage === 'workspace' && result && (
        <div className="fade-in">
          <ProductWorkspace
            initialProduct={{
              upc: result.product.upc ?? upc ?? '',
              product_name: result.product.product_name ?? '',
              brand: result.product.brand ?? '',
              category: result.product.category ?? '',
              pack_size: result.product.pack_size ?? '',
              key_tags: result.product.key_tags ?? [],
              target_audience: result.product.target_audience ?? '',
              special_notes: result.product.special_notes ?? '',
              image_url: result.product.image_url ?? null,
            }}
            initialListing={result.listing ?? null}
            sourceInfo={{
              source: result.source,
              confidence: result.confidence,
              source_urls: result.source_urls ?? [],
            }}
            dataSource={result.source ?? 'manual'}
            onSaved={() => router.push('/catalog')}
          />
        </div>
      )}
    </div>
  );
}

// ===== Skeleton workspace shown during wait =====
function SkeletonWorkspace({ progressText }: { progressText: string }) {
  return (
    <div className="space-y-8">
      <div className="bg-blue-50 border border-blue-200 rounded p-3 flex items-center gap-3">
        <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <span className="text-sm text-blue-900 transition-opacity">{progressText}</span>
      </div>

      <section>
        <h2 className="text-lg font-semibold mb-4">Product Findings</h2>
        <div className="grid grid-cols-2 gap-4">
          <SkelField label="UPC" />
          <SkelField label="Pack Size" />
          <SkelField label="Product Name" full />
          <SkelField label="Brand" />
          <SkelField label="Category" />
          <div className="col-span-2">
            <div className="text-sm font-medium text-gray-700 mb-1">Key Tags</div>
            <div className="flex flex-wrap gap-2">
              {[60, 80, 70, 90, 65].map((w, i) => (
                <div key={i} className="skeleton h-7" style={{ width: `${w}px` }} />
              ))}
            </div>
          </div>
          <SkelField label="Target Audience" full lines={2} />
          <SkelField label="Special Notes" full lines={2} />
        </div>
      </section>

      <section className="border-t pt-8">
        <h2 className="text-lg font-semibold mb-4">Listing Draft</h2>
        <SkelField label="Title" full />
        <div className="mt-4">
          <div className="text-sm font-medium mb-2">Bullet Points</div>
          <div className="space-y-2">
            {[1, 2, 3, 4].map(i => <div key={i} className="skeleton h-10 w-full" />)}
          </div>
        </div>
        <div className="mt-4">
          <div className="text-sm font-medium mb-2">Search Tags</div>
          <div className="skeleton h-16 w-full" />
        </div>
      </section>
    </div>
  );
}

function SkelField({
  label, full, lines = 1,
}: { label: string; full?: boolean; lines?: number }) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <div className="text-sm font-medium text-gray-700 mb-1">{label}</div>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton h-10 w-full" style={{ marginTop: i ? 4 : 0 }} />
      ))}
    </div>
  );
}