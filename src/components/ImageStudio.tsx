'use client';

import { useEffect, useState, useRef } from 'react';

type ProductImage = {
    id: string;
    public_url: string;
    prompt: string | null;
    source: string;
    shot_type?: string;
    is_selected: boolean;
    is_hero: boolean;
  };

type Props = {
  productId: string | null;       // null until product saved
  publicImageUrl: string | null;  // from OFF/Go-UPC/web
  onNeedSave: () => Promise<string | null>;  // ask parent to save, get id
  productUpc?: string | null; //needed for nutritional info
};

export default function ImageStudio({ productId, publicImageUrl, onNeedSave, productUpc }: Props) {
  const [images, setImages] = useState<ProductImage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [baseChoice, setBaseChoice] = useState<'public' | 'uploaded' | null>(
    publicImageUrl ? 'public' : null
  );
  const [uploadedBase, setUploadedBase] = useState<{ b64: string; mime: string } | null>(null);
  const [nutLoading, setNutLoading] = useState(false);
  const [nutPreview, setNutPreview] = useState<{
    origin: 'off_photo' | 'off_rendered';
    preview_url?: string;
    preview_data_uri?: string;
    allergens?: string | null;
  } | null>(null);
  const [shotType, setShotType] = useState<
  'product_only' | 'lifestyle' | 'group' | 'nutrition' | 'custom'
  >('product_only');

  const SHOT_PRESETS: Record<string, string> = {
    product_only: 'Clean product-only pack shot on a plain white background, soft even studio lighting, product centered, no props.',
    lifestyle: 'On a kitchen counter in natural morning light, tasteful props, shallow depth of field.',
    group: 'Several units of the product arranged neatly together.',
    custom: '',
    nutrition: '',
  };
  function pickShot(t: typeof shotType) {
    setShotType(t);
    setPrompt(SHOT_PRESETS[t] ?? '');
  }
  const fileRef = useRef<HTMLInputElement>(null);

  // Load existing images when productId becomes available
  useEffect(() => {
    if (!productId) return;
    fetch(`/api/products/${productId}/images`)
      .then(r => r.json())
      .then(d => setImages(d.images ?? []))
      .catch(() => {});
  }, [productId]);

  async function ensureProductId(): Promise<string | null> {
    if (productId) return productId;
    return await onNeedSave();  // parent saves product, returns new id
  }

  function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      const b64 = result.split(',')[1];
      setUploadedBase({ b64, mime: file.type || 'image/png' });
      setBaseChoice('uploaded');
    };
    reader.readAsDataURL(file);
  }

  async function handleGenerate() {
    setError(null);
    if (!prompt.trim()) { setError('Describe the image you want'); return; }

    const pid = await ensureProductId();
    if (!pid) { setError('Save the product first (fill required fields).'); return; }

    setGenerating(true);
    try {
      if (baseChoice === 'uploaded' && uploadedBase) {
        await fetch('/api/upload-base-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product_id: pid, image_base64: uploadedBase.b64 }),
        });
      }

      const res = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product_id: pid,
          prompt: prompt.trim(),
          shot_type: shotType,
          ...(baseChoice === 'uploaded' && uploadedBase
            ? { base_image_base64: uploadedBase.b64, base_image_mime: uploadedBase.mime }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || data.error);

      setImages(prev => [...prev, data.image]);
      setPrompt('');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function persistSelection(next: ProductImage[]) {
    if (!productId) return;
    const selected = next.filter(i => i.is_selected).map(i => i.id);
    const hero = next.find(i => i.is_hero)?.id ?? null;
    await fetch('/api/select-images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId, selected_ids: selected, hero_id: hero }),
    });
  }

  function toggleSelect(id: string) {
    setImages(prev => {
      const next = prev.map(i =>
        i.id === id ? { ...i, is_selected: !i.is_selected } : i
      );
      persistSelection(next);
      return next;
    });
  }

  function setHero(id: string) {
    setImages(prev => {
      const next = prev.map(i => ({
        ...i,
        is_hero: i.id === id,
        is_selected: i.id === id ? true : i.is_selected,
      }));
      persistSelection(next);
      return next;
    });
  }

  return (
    <section className="border-t pt-8">
      <h2 className="text-lg font-semibold mb-4">Product Imagery</h2>

      {/* Base image selection */}
      <div className="mb-6">
        <div className="text-sm font-medium mb-2">Base image (the model edits this)</div>
        <div className="flex gap-4 items-start">
          {publicImageUrl && (
            <label className={'border-2 rounded p-1 cursor-pointer ' +
              (baseChoice === 'public' ? 'border-blue-600' : 'border-gray-200')}>
              <input type="radio" className="sr-only" checked={baseChoice === 'public'}
                onChange={() => setBaseChoice('public')} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={publicImageUrl} alt="public" className="w-28 h-28 object-contain" />
              <div className="text-xs text-center mt-1">From source</div>
            </label>
          )}

          <div className={'border-2 rounded p-1 ' +
            (baseChoice === 'uploaded' ? 'border-blue-600' : 'border-gray-200')}>
            {uploadedBase ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`data:${uploadedBase.mime};base64,${uploadedBase.b64}`}
                alt="uploaded" className="w-28 h-28 object-contain" />
            ) : (
              <div className="w-28 h-28 flex items-center justify-center text-xs text-gray-400">
                no upload
              </div>
            )}
            <button onClick={() => fileRef.current?.click()}
              className="text-xs text-blue-600 hover:underline w-full text-center mt-1">
              Upload my own
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden"
              onChange={onPickFile} />
          </div>
        </div>
        {!publicImageUrl && !uploadedBase && (
          <p className="text-xs text-amber-700 mt-2">
            No source image found — upload a product photo to get the best results.
          </p>
        )}
      </div>

      {/* Shot type tabs */}
      <div className="mb-6">
        <div className="text-sm font-medium mb-2">Shot type</div>
        <div className="flex flex-wrap gap-2 mb-3">
          {([
            ['product_only', 'Product only'],
            ['lifestyle', 'Lifestyle'],
            ['group', 'Group / pack'],
            ['nutrition', 'Nutrition'],
            ['custom', 'Custom'],
          ] as const).map(([val, label]) => (
            <button key={val} type="button" onClick={() => pickShot(val)}
              className={'px-3 py-1.5 rounded-full text-sm border ' +
                (shotType === val
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300')}>
              {label}
            </button>
          ))}
        </div>

        {shotType === 'nutrition' ? (
          <div className="space-y-3">
            <div className="bg-amber-50 border border-amber-200 rounded p-3 text-sm">
              Nutrition data is sourced from Open Food Facts OFF and rendered into a clean
              label. Verify against physical packaging before publishing — OFF data is
              real but can be outdated or incorrect.
            </div>

            <div className="flex gap-2 items-center">
              <span title={!productUpc ? 'Add a UPC to look up nutrition from Open Food Facts.' : ''}>
                <button
                  disabled={!productUpc || nutLoading}
                  onClick={async () => {
                    setError(null);
                    const pid = await ensureProductId();
                    if (!pid) { setError('Save the product first (fill required fields).'); return; }
                    setNutLoading(true); setNutPreview(null);
                    try {
                      const res = await fetch('/api/find-nutrition', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ product_id: pid }),
                      });
                      const d = await res.json();
                      if (d.status === 'found') setNutPreview(d);
                      else if (d.status === 'no_upc') setError('This product has no UPC — add one to look up nutrition.');
                      else setError('No nutrition data found in Open Food Facts — please upload the back-of-pack photo.');
                    } catch (e: any) { setError(e.message); }
                    finally { setNutLoading(false); }
                  }}
                  className="bg-blue-600 text-white px-4 py-2 rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed">
                  {nutLoading ? 'Bari is checking Open Food Facts…' : 'Look up nutrition'}
                </button>
              </span>

              <button
                onClick={async () => {
                  const pid = await ensureProductId();
                  if (!pid) { setError('Save the product first.'); return; }
                  fileRef.current?.click();
                }}
                className="px-4 py-2 border rounded text-sm">
                Upload my own
              </button>
            </div>

            {!productUpc && (
              <p className="text-xs text-amber-700">
                Add a UPC above to enable automatic nutrition lookup.
              </p>
            )}

            {nutPreview && (
              <div className="border-2 border-blue-300 rounded p-4 bg-blue-50/40">
                <div className="text-sm font-medium mb-2">
                  Bari pulled this from {nutPreview.origin === 'off_photo'
                    ? 'Open Food Facts (real photo)'
                    : 'Open Food Facts (data rendered to label)'}. Verify before attaching:
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={nutPreview.preview_url ?? nutPreview.preview_data_uri}
                  alt="nutrition preview"
                  className="max-h-96 border bg-white mx-auto mb-3" />
                {nutPreview.allergens && (
                  <div className="text-xs bg-amber-100 border border-amber-200 rounded px-2 py-1 mb-3">
                    Allergens: <strong>{nutPreview.allergens}</strong> — confirm this is accurate.
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      setError(null);
                      const pid = await ensureProductId();
                      if (!pid) return;
                      try {
                        const res = await fetch('/api/nutrition-confirm', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            product_id: pid,
                            origin: nutPreview.origin,
                            image_url: nutPreview.preview_url,
                            image_base64: nutPreview.preview_data_uri,
                          }),
                        });
                        const d = await res.json();
                        if (!res.ok) throw new Error(d.detail || d.error);
                        setImages(prev => [
                          ...prev.filter(i =>
                            !(i.shot_type === 'nutrition' &&
                              ['off', 'off_rendered'].includes(i.source))),
                          d.image,
                        ]);
                        setNutPreview(null);
                      } catch (e: any) { setError(e.message); }
                    }}
                    className="bg-green-600 text-white px-4 py-2 rounded text-sm">
                    Approve &amp; attach
                  </button>
                  <button onClick={() => setNutPreview(null)}
                    className="px-4 py-2 border rounded text-sm">
                    Reject — I'll upload instead
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              rows={2}
              placeholder='Describe the shot, or tweak the suggested prompt above.'
              className="inp"
            />
            <button onClick={handleGenerate} disabled={generating}
              className="mt-2 bg-blue-600 text-white px-5 py-2 rounded disabled:opacity-50">
              {generating ? 'Shooting…' : 'Ask Bari to shoot'}
            </button>
            {images.length > 0 && (
              <span className="ml-3 text-xs text-gray-500">
                Tip: refer to the last image — "make it warmer", "add a wooden board".
              </span>
            )}
            {error && (
              <div className="mt-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-sm">
                {error}
              </div>
            )}
          </>
        )}
      </div>

      {/* Generated gallery */}
      {images.length > 0 && (
        <div>
          <div className="text-sm font-medium mb-2">
            Generated images — tap to select for export, star one as hero
          </div>
          <div className="grid grid-cols-3 gap-3">
            {images.map(img => (
              <div key={img.id}
                className={'relative border-2 rounded overflow-hidden ' +
                  (img.is_selected ? 'border-green-600' : 'border-gray-200')}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.public_url} alt={img.prompt ?? ''}
                  className="w-full h-40 object-cover cursor-pointer"
                  onClick={() => toggleSelect(img.id)} />
                <div className="absolute top-1 right-1 flex gap-1">
                  <button onClick={() => setHero(img.id)}
                    title="Set as hero"
                    className={'text-xs px-1.5 py-0.5 rounded ' +
                      (img.is_hero ? 'bg-yellow-400' : 'bg-white/80')}>
                    ★
                  </button>
                </div>
                {img.is_selected && (
                  <div className="absolute bottom-1 left-1 bg-green-600 text-white text-xs px-1.5 rounded">
                    selected
                  </div>
                )}
                {img.source === 'uploaded' && (
                  <div className="absolute top-1 left-1 bg-gray-700 text-white text-xs px-1.5 rounded">
                    base
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}