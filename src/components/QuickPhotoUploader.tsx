import { useRef, useState } from 'react';
import { Camera, CheckCircle2, ImagePlus, Mic, Plus, Sparkles, Square, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/session';
import { compressImageFile, formatBytes } from '../lib/imageUtils';
import { parseVariantRows } from '../lib/catalogRules';
import type { AISuggestedProduct, CategoryDTO, ProductDTO } from '../types/store';

interface QuickPhotoUploaderProps {
  categories: CategoryDTO[];
  editingProduct?: ProductDTO | null;
  onCancelEdit?: () => void;
  onSaved: () => void;
}

interface VariantRow {
  sizeLabel: string;
  price: string;
  compareAtPrice: string;
  stockQuantity: string;
  /** The stock shown when the editor opened. The server changes stock only by what the shopkeeper edits. */
  seenStockQuantity?: number;
}

export function QuickPhotoUploader({
  categories,
  editingProduct,
  onCancelEdit,
  onSaved,
}: QuickPhotoUploaderProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [images, setImages] = useState<string[]>(
    editingProduct?.images.map((i) => i.url) ?? [],
  );
  const [compressionNote, setCompressionNote] = useState('');
  const [voiceNotes, setVoiceNotes] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [aiGeneratedFlag, setAiGeneratedFlag] = useState(false);
  const [shopkeeperConfirmedAi, setShopkeeperConfirmedAi] = useState(false);

  const [name, setName] = useState(editingProduct?.name ?? '');
  const [categoryId, setCategoryId] = useState<string>(
    editingProduct?.categoryId ? String(editingProduct.categoryId) : String(categories[0]?.id ?? ''),
  );
  const [fragranceFamily, setFragranceFamily] = useState(
    editingProduct?.fragranceFamily ?? 'Oud',
  );
  const [intensity, setIntensity] = useState(editingProduct?.intensity ?? 'Balanced');
  const [topNotes, setTopNotes] = useState(editingProduct?.topNotes ?? '');
  const [middleNotes, setMiddleNotes] = useState(editingProduct?.middleNotes ?? '');
  const [baseNotes, setBaseNotes] = useState(editingProduct?.baseNotes ?? '');
  const [longevity, setLongevity] = useState(editingProduct?.longevity ?? '');
  const [description, setDescription] = useState(editingProduct?.description ?? '');
  const [discountPercent, setDiscountPercent] = useState(
    String(editingProduct?.discountPercent ?? 0),
  );
  const [isFeatured, setIsFeatured] = useState(editingProduct?.isFeatured ?? false);
  const [isBestSeller, setIsBestSeller] = useState(editingProduct?.isBestSeller ?? false);
  const [isNewArrival, setIsNewArrival] = useState(editingProduct?.isNewArrival ?? true);
  const [isGiftSet, setIsGiftSet] = useState(editingProduct?.isGiftSet ?? false);

  const [variants, setVariants] = useState<VariantRow[]>(
    editingProduct?.variants.length
      ? editingProduct.variants.map((v) => ({
          sizeLabel: v.sizeLabel,
          price: String(v.price),
          compareAtPrice: v.compareAtPrice ? String(v.compareAtPrice) : '',
          stockQuantity: String(v.stockQuantity),
          seenStockQuantity: v.stockQuantity,
        }))
      : [
          { sizeLabel: '3ml', price: '590', compareAtPrice: '', stockQuantity: '25' },
          { sizeLabel: '6ml', price: '1090', compareAtPrice: '', stockQuantity: '20' },
          { sizeLabel: '12ml', price: '1990', compareAtPrice: '', stockQuantity: '12' },
          { sizeLabel: '24ml', price: '3690', compareAtPrice: '', stockQuantity: '6' },
        ],
  );
  const [customSizeLabel, setCustomSizeLabel] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [statusSuccess, setStatusSuccess] = useState('');

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setStatusError('');
    try {
      let totalOrig = 0;
      let totalComp = 0;
      const newUrls: string[] = [];
      for (const file of Array.from(fileList).slice(0, 6 - images.length)) {
        const res = await compressImageFile(file);
        totalOrig += res.originalBytes;
        totalComp += res.compressedBytes;
        newUrls.push(res.dataUrl);
      }
      setImages((prev) => [...prev, ...newUrls].slice(0, 6));
      if (totalOrig > 0) {
        setCompressionNote(
          `Compressed ${newUrls.length} photo(s): ${formatBytes(totalOrig)} → ${formatBytes(totalComp)}`,
        );
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to compress selected image.');
    }
  };

  const handleToggleVoice = async () => {
    setStatusError('');
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = String(reader.result);
              resolve(res.split(',')[1] || '');
            };
            reader.onerror = () => reject(new Error('Failed to read audio'));
            reader.readAsDataURL(blob);
          });

          const res = await authFetch('/api/ai/transcribe-voice', {
            method: 'POST',
            body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Voice transcription failed.');
          setVoiceNotes((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
        } catch (err) {
          setStatusError(err instanceof Error ? err.message : 'Unable to transcribe voice note.');
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setStatusError('Microphone permission is needed to record Gujarati, Hindi, or English voice notes.');
    }
  };

  const handleGenerateAISuggestions = async () => {
    if (images.length === 0 && !voiceNotes.trim()) {
      setStatusError('Take a photo or record/type quick notes first so AI can suggest details.');
      return;
    }
    setSuggesting(true);
    setStatusError('');
    try {
      let imageBase64: string | undefined;
      let mimeType: string | undefined;
      const firstImg = images[0];
      if (firstImg && firstImg.startsWith('data:')) {
        const [meta, b64] = firstImg.split(',');
        imageBase64 = b64;
        mimeType = meta.match(/data:([^;]+)/)?.[1] || 'image/jpeg';
      }

      const res = await authFetch('/api/ai/suggest-product', {
        method: 'POST',
        body: JSON.stringify({ imageBase64, mimeType, notes: voiceNotes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI suggestion failed.');

      const s: AISuggestedProduct = data.suggestion;
      setName(s.suggestedName);
      setFragranceFamily(s.fragranceFamily);
      setIntensity(s.intensity);
      setTopNotes(s.topNotes);
      setMiddleNotes(s.middleNotes);
      setBaseNotes(s.baseNotes);
      setDescription(s.suggestedDescription);

      const matchedCat = categories.find(
        (c) => c.name.toLowerCase() === s.suggestedCategory.toLowerCase(),
      );
      if (matchedCat) setCategoryId(String(matchedCat.id));

      setVariants([
        { sizeLabel: '3ml', price: String(s.suggestedPrice3ml), compareAtPrice: '', stockQuantity: '25' },
        { sizeLabel: '6ml', price: String(s.suggestedPrice6ml), compareAtPrice: '', stockQuantity: '20' },
        { sizeLabel: '12ml', price: String(s.suggestedPrice12ml), compareAtPrice: '', stockQuantity: '12' },
        { sizeLabel: '24ml', price: String(s.suggestedPrice24ml), compareAtPrice: '', stockQuantity: '6' },
      ]);

      setAiGeneratedFlag(true);
      setShopkeeperConfirmedAi(false);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to generate AI suggestions.');
    } finally {
      setSuggesting(false);
    }
  };

  const handleAddCustomSize = () => {
    const label = customSizeLabel.trim();
    if (!label) return;
    setVariants((prev) => [
      ...prev,
      { sizeLabel: label, price: '2500', compareAtPrice: '', stockQuantity: '10' },
    ]);
    setCustomSizeLabel('');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (aiGeneratedFlag && !shopkeeperConfirmedAi) {
      setStatusError('Please tick the confirmation box to verify the AI-suggested product details before publishing.');
      return;
    }
    // Same rules as the server. A blank price or stock is reported here instead of being saved as 499 or 0.
    const sizes = parseVariantRows(
      variants.map((v) => ({
        sizeLabel: v.sizeLabel,
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        stockQuantity: v.stockQuantity,
        seenStockQuantity: v.seenStockQuantity,
      })),
    );
    if (!sizes.ok) {
      setStatusError(sizes.error);
      return;
    }

    setPublishing(true);
    setStatusError('');
    setStatusSuccess('');

    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        categoryId: categoryId ? Number(categoryId) : null,
        fragranceFamily,
        intensity,
        topNotes,
        middleNotes,
        baseNotes,
        longevity: longevity.trim(),
        discountPercent: Number(discountPercent) || 0,
        isFeatured,
        isBestSeller,
        isNewArrival,
        isGiftSet,
        images,
        variants: sizes.value,
      };

      const url = editingProduct
        ? `/api/admin/products/${editingProduct.id}`
        : '/api/admin/products';
      const method = editingProduct ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save product.');

      setStatusSuccess(editingProduct ? 'Product updated.' : 'Product published live to store!');
      if (!editingProduct) {
        setImages([]);
        setVoiceNotes('');
        setName('');
        setDescription('');
        setLongevity('');
        setAiGeneratedFlag(false);
        setShopkeeperConfirmedAi(false);
      }
      onSaved();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to publish product.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <form onSubmit={handlePublish} className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#141715]">
            {editingProduct ? `Edit: ${editingProduct.name}` : 'WhatsApp-Easy Photo & Voice Upload'}
          </h2>
          <p className="text-xs text-[#141715]/65 mt-0.5">
            Snap bottle photos, speak in Gujarati / Hindi / English, confirm AI suggestions, and publish in 20 seconds.
          </p>
        </div>
        {editingProduct && onCancelEdit && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="px-3.5 py-2 text-xs font-semibold border border-[#141715]/15 rounded-lg hover:bg-[#F1ECE1] cursor-pointer"
          >
            Cancel Edit
          </button>
        )}
      </div>

      {/* Step 1: Camera & Gallery Upload */}
      <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-4">
        <div className="text-xs font-semibold text-[#141715]/75">
          1. Bottle Photos (Auto-Compressed for Fast Loading)
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-[#0B3B2B] text-[#F9F6F0] text-sm font-semibold hover:bg-[#092A20] cursor-pointer min-h-[52px]"
          >
            <Camera className="w-5 h-5" />
            <span>Take Photo with Camera</span>
          </button>

          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => handleFilesSelected(e.target.files)}
          />
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="flex items-center justify-center gap-2.5 py-4 px-4 rounded-xl bg-[#F9F6F0] border border-[#141715]/15 text-[#141715] text-sm font-semibold hover:border-[#0B3B2B] cursor-pointer min-h-[52px]"
          >
            <ImagePlus className="w-5 h-5 text-[#0B3B2B]" />
            <span>Upload from Gallery (Up to 6)</span>
          </button>
        </div>

        {compressionNote && (
          <p className="text-xs text-[#0B3B2B] font-medium">{compressionNote}</p>
        )}

        {images.length > 0 && (
          <div className="flex flex-wrap gap-3 pt-1">
            {images.map((url, idx) => (
              <div key={idx} className="relative w-24 h-24 rounded-xl overflow-hidden border border-[#141715]/12">
                <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  aria-label="Remove image"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#141715]/80 text-white flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: Gujarati/Hindi/English Voice Input + AI Suggestions */}
      <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#141715]/75">
            2. Voice or Quick Shopkeeper Notes (Gujarati / Hindi / English)
          </span>
          <button
            type="button"
            onClick={handleToggleVoice}
            disabled={transcribing}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer min-h-[40px] ${
              isRecording
                ? 'bg-[#991B1B] text-white'
                : 'bg-[#F1ECE1] text-[#141715] hover:bg-[#E5DEC9]'
            }`}
          >
            {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4 text-[#0B3B2B]" />}
            <span>
              {transcribing
                ? 'Transcribing voice...'
                : isRecording
                ? 'Stop Recording'
                : 'Speak Notes (Gujarati / Hindi / EN)'}
            </span>
          </button>
        </div>

        <textarea
          rows={2}
          value={voiceNotes}
          onChange={(e) => setVoiceNotes(e.target.value)}
          placeholder="Example: Royal saffron oud attar, 6ml 1400 rupiya, mild rose & sandalwood base..."
          className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
        />

        <button
          type="button"
          onClick={handleGenerateAISuggestions}
          disabled={suggesting}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#B68D40] text-[#FFFFFF] rounded-lg hover:bg-[#9C7632] disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>{suggesting ? 'Analyzing Photo & Voice...' : 'Suggest Name, Category & Notes with AI'}</span>
        </button>

        {aiGeneratedFlag && (
          <div className="p-3.5 rounded-xl bg-[#FEF3C7] border border-[#D97706]/30 flex items-start gap-3">
            <input
              id="confirm-ai-checkbox"
              type="checkbox"
              checked={shopkeeperConfirmedAi}
              onChange={(e) => setShopkeeperConfirmedAi(e.target.checked)}
              className="mt-1 w-4 h-4 accent-[#0B3B2B] cursor-pointer"
            />
            <label htmlFor="confirm-ai-checkbox" className="text-xs text-[#78350F] cursor-pointer leading-relaxed">
              <strong>Shopkeeper Confirmation Required:</strong> AI pre-filled the product name, category, scent notes, and prices below. Please review or edit any field, then check this box to confirm before publishing.
            </label>
          </div>
        )}
      </div>

      {/* Step 3: Product Details & Pricing */}
      <div className="bg-[#FFFFFF] border border-[#141715]/10 rounded-xl p-5 space-y-4">
        <div className="text-xs font-semibold text-[#141715]/75">
          3. Product Details, Fragrance Pyramid & Sizes
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">
              Product Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Al-Shams Royal Oud"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">
              Category
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">
              Fragrance Family
            </label>
            <select
              value={fragranceFamily}
              onChange={(e) => setFragranceFamily(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
            >
              {['Oud', 'White Musk', 'Black Musk', 'Rose', 'Amber', 'Floral', 'Woody', 'Fresh'].map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">
              Sillage Strength
            </label>
            <select
              value={intensity}
              onChange={(e) => setIntensity(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
            >
              <option value="Mild">Mild</option>
              <option value="Balanced">Balanced</option>
              <option value="Intense">Intense</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#141715]/70 mb-1">
            Product Description *
          </label>
          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the maturation, aroma profile, and wear..."
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#141715]/15 bg-[#F9F6F0] focus:outline-none focus:border-[#0B3B2B]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">Top Notes</label>
            <input
              type="text"
              value={topNotes}
              onChange={(e) => setTopNotes(e.target.value)}
              placeholder="Saffron, Bergamot"
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">Heart Notes</label>
            <input
              type="text"
              value={middleNotes}
              onChange={(e) => setMiddleNotes(e.target.value)}
              placeholder="Damask Rose, Amber"
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">Base Notes</label>
            <input
              type="text"
              value={baseNotes}
              onChange={(e) => setBaseNotes(e.target.value)}
              placeholder="Aged Oud, Sandalwood"
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#141715]/70 mb-1">
              Longevity (optional)
            </label>
            <input
              type="text"
              value={longevity}
              onChange={(e) => setLongevity(e.target.value)}
              placeholder="e.g., 6–8 hours on skin"
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0]"
            />
          </div>
        </div>

        {/* Sizes & Pricing */}
        <div className="pt-3 border-t border-[#141715]/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#141715]/75">
              Sizes, Prices (₹) & Stock
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customSizeLabel}
                onChange={(e) => setCustomSizeLabel(e.target.value)}
                placeholder="Custom size (e.g. 50ml)"
                className="px-2.5 py-1 text-xs rounded-lg border border-[#141715]/15 bg-[#F9F6F0] w-36"
              />
              <button
                type="button"
                onClick={handleAddCustomSize}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#141715] text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Size</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {variants.map((v, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center bg-[#F9F6F0] p-2.5 rounded-lg border border-[#141715]/8"
              >
                <input
                  type="text"
                  value={v.sizeLabel}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, sizeLabel: e.target.value } : row)),
                    )
                  }
                  className="col-span-3 px-2.5 py-1.5 text-xs font-semibold rounded border border-[#141715]/15 bg-white"
                  placeholder="6ml"
                />
                <input
                  type="number"
                  value={v.price}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, price: e.target.value } : row)),
                    )
                  }
                  className="col-span-3 px-2.5 py-1.5 text-xs rounded border border-[#141715]/15 bg-white tabular-nums"
                  placeholder="Price ₹"
                />
                <input
                  type="number"
                  value={v.compareAtPrice}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, compareAtPrice: e.target.value } : row,
                      ),
                    )
                  }
                  className="col-span-3 px-2.5 py-1.5 text-xs rounded border border-[#141715]/15 bg-white tabular-nums"
                  placeholder="MRP (opt)"
                />
                <input
                  type="number"
                  value={v.stockQuantity}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, stockQuantity: e.target.value } : row,
                      ),
                    )
                  }
                  className="col-span-2 px-2.5 py-1.5 text-xs rounded border border-[#141715]/15 bg-white tabular-nums"
                  placeholder="Stock"
                />
                <button
                  type="button"
                  onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-[#141715]/45 hover:text-[#991B1B] flex justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Merchandising flags */}
        <div className="flex flex-wrap gap-4 pt-2 text-xs text-[#141715]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} className="accent-[#0B3B2B]" />
            <span>Featured</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} className="accent-[#0B3B2B]" />
            <span>Best Seller</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} className="accent-[#0B3B2B]" />
            <span>New Arrival</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isGiftSet} onChange={(e) => setIsGiftSet(e.target.checked)} className="accent-[#0B3B2B]" />
            <span>Gift Set</span>
          </label>
          <div className="inline-flex items-center gap-1.5">
            <span>Discount %:</span>
            <input
              type="number"
              min={0}
              max={80}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
              className="w-16 px-2 py-1 rounded border border-[#141715]/15 bg-[#F9F6F0] tabular-nums"
            />
          </div>
        </div>
      </div>

      {statusError && (
        <p className="text-xs text-[#991B1B] bg-[#FEE2E2] px-4 py-3 rounded-xl">{statusError}</p>
      )}
      {statusSuccess && (
        <div className="text-xs text-[#0B3B2B] bg-[#DCFCE7] px-4 py-3 rounded-xl flex items-center gap-2 font-semibold">
          <CheckCircle2 className="w-4 h-4" />
          <span>{statusSuccess}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={publishing}
        className="w-full sm:w-auto px-8 py-3.5 text-sm font-semibold bg-[#0B3B2B] text-[#F9F6F0] rounded-xl hover:bg-[#092A20] disabled:opacity-50 cursor-pointer"
      >
        {publishing
          ? 'Saving...'
          : editingProduct
          ? 'Save Product Changes'
          : 'Confirm & Publish Attar Live'}
      </button>
    </form>
  );
}
