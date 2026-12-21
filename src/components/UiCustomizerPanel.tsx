import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Image as ImageIcon,
  Layout,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Tag,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  ACCENT_COLOR_PRESETS,
  BADGE_COLOR_PRESETS,
  BG_COLOR_PRESETS,
  EDITABLE_CARDS,
  resizeImageToDataUrl,
  useUiCustomizer,
  type EditableCardId,
} from '../utils/uiCustomizer';
import {
  EDITABLE_SECTIONS,
  useUiLayoutCustomizer,
  type EditableSectionId,
  type LayoutAlign,
  type LayoutDensity,
  type LayoutRadius,
  type ThumbSize,
  type TitleSize,
} from '../utils/uiLayoutCustomizer';
import { NewStarburstBadge } from './NewStarburstBadge';

interface UiCustomizerPanelProps {
  open: boolean;
  onClose: () => void;
  initialSection?: 'all' | 'learn' | 'games' | 'banners';
  initialBannerId?: EditableSectionId;
}

const SECTION_COLOR_SWATCHES = [
  { label: 'Marigold', hex: '#FFD21E' },
  { label: 'Obsidian', hex: '#141410' },
  { label: 'Charcoal', hex: '#1A1A15' },
  { label: 'Cream', hex: '#FFF7D6' },
  { label: 'Warm White', hex: '#FAF9F5' },
  { label: 'Pure White', hex: '#FFFFFF' },
  { label: 'Amber', hex: '#F59E0B' },
  { label: 'Coral', hex: '#EF4444' },
];

export const UiCustomizerPanel: React.FC<UiCustomizerPanelProps> = ({
  open,
  onClose,
  initialSection = 'all',
  initialBannerId,
}) => {
  const { updateCard, resetCard, resetAll, getCardVisual } = useUiCustomizer();
  const { updateSection, resetSection, resetAllSections, getSection } = useUiLayoutCustomizer();

  const resolveDefaultTab = (): 'banners' | 'learn' | 'games' => {
    if (initialBannerId || initialSection === 'banners') return 'banners';
    if (initialSection === 'games') return 'games';
    if (initialSection === 'learn') return 'learn';
    return 'banners';
  };

  const [tab, setTab] = useState<'banners' | 'learn' | 'games'>(resolveDefaultTab);
  const [selectedCardId, setSelectedCardId] = useState<EditableCardId>(
    initialSection === 'games' ? 'game_theatre' : 'learn_finder'
  );
  const [selectedBannerId, setSelectedBannerId] = useState<EditableSectionId>(
    initialBannerId || 'home_continue'
  );
  const [urlInput, setUrlInput] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialBannerId) {
      setTab('banners');
      setSelectedBannerId(initialBannerId);
    } else if (initialSection === 'banners') {
      setTab('banners');
    } else if (initialSection === 'games') {
      setTab('games');
    } else if (initialSection === 'learn') {
      setTab('learn');
    }
  }, [open, initialBannerId, initialSection]);

  if (!open) return null;

  const filteredCards =
    tab === 'games'
      ? EDITABLE_CARDS.filter((c) => c.section === 'games')
      : EDITABLE_CARDS.filter((c) => c.section === 'learn');

  const activeCardId = filteredCards.some((c) => c.id === selectedCardId)
    ? selectedCardId
    : filteredCards[0]?.id || 'learn_finder';

  const cardVis = getCardVisual(activeCardId);
  const sec = getSection(selectedBannerId);

  const handleSelectCard = (id: EditableCardId) => {
    setSelectedCardId(id);
    setUploadError('');
    const current = getCardVisual(id);
    setUrlInput(current.bgImage.startsWith('data:') ? '' : current.bgImage);
  };

  const handleFileChange = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Pilih file gambar (PNG, JPG, WebP).');
      return;
    }
    try {
      setUploadError('');
      const dataUrl = await resizeImageToDataUrl(file, 560);
      updateCard(activeCardId, { bgImage: dataUrl });
      setUrlInput('');
    } catch {
      setUploadError('Gagal memproses gambar. Coba file lain.');
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      updateCard(activeCardId, { bgImage: '' });
      return;
    }
    if (
      !/^https?:\/\//i.test(trimmed) &&
      !trimmed.startsWith('data:image/') &&
      !trimmed.startsWith('/')
    ) {
      setUploadError('Masukkan URL gambar yang valid (https://...).');
      return;
    }
    setUploadError('');
    updateCard(activeCardId, { bgImage: trimmed });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-white border border-zinc-200 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#FFD21E] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-zinc-950 text-[#FFD21E] flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-zinc-950 leading-tight truncate">
                UI Customizer · All Screens
              </h2>
              <p className="text-[11px] font-medium text-zinc-900/80 truncate">
                Edit title, caption, tombol, warna, gambar icon, badge NEW & tinggi layout
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close UI Customizer"
            className="w-8 h-8 rounded-full bg-white/65 hover:bg-white text-zinc-950 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-zinc-200 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100">
            {(
              [
                { id: 'banners', label: 'Banners & Layout' },
                { id: 'learn', label: 'Learn Cards (5)' },
                { id: 'games', label: 'Games Cards (6)' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setUploadError('');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                  tab === t.id
                    ? 'bg-[#FFD21E] text-zinc-950'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {!confirmResetAll ? (
            <button
              type="button"
              onClick={() => setConfirmResetAll(true)}
              className="text-[11px] font-bold text-zinc-500 hover:text-zinc-950 flex items-center gap-1 px-2 py-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset All</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  resetAll();
                  resetAllSections();
                  setUrlInput('');
                  setConfirmResetAll(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetAll(false)}
                className="px-2 py-1 rounded-lg bg-zinc-200 text-zinc-800 text-[11px] font-bold"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'banners' ? (
            <>
              {/* Banner Picker Strip */}
              <div>
                <div className="text-[11px] font-bold text-zinc-500 mb-2">
                  Pilih container / header yang ingin diedit:
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {EDITABLE_SECTIONS.map((item) => {
                    const active = item.id === selectedBannerId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedBannerId(item.id)}
                        className={`shrink-0 px-3 py-2 rounded-2xl border text-left transition-all ${
                          active
                            ? 'border-[#FFD21E] bg-amber-50 ring-2 ring-[#FFD21E]/40'
                            : 'border-zinc-200 bg-zinc-50 hover:border-zinc-400'
                        }`}
                      >
                        <span className="block text-xs font-bold text-zinc-950 whitespace-nowrap">
                          {item.label}
                        </span>
                        <span className="block text-[10px] text-zinc-500 whitespace-nowrap">
                          {item.group}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Reset Header */}
              <div className="flex items-center justify-between rounded-2xl bg-zinc-50 border border-zinc-200 px-4 py-2.5">
                <div>
                  <div className="text-xs font-extrabold text-zinc-950">{sec.meta.label}</div>
                  <div className="text-[10px] text-zinc-500">
                    Perubahan langsung terlihat di belakang dialog ini
                  </div>
                </div>
                {sec.isCustomized && (
                  <button
                    type="button"
                    onClick={() => resetSection(selectedBannerId)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-zinc-900 text-[11px] font-bold"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Continue Course Geometry Sliders */}
              {sec.meta.isContinueCourse && (
                <section className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 space-y-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                    <Sliders className="w-3.5 h-3.5 text-amber-700" />
                    <span>Tinggi & Layout Continue Course (Mobile Home)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-zinc-700">
                        <span>Padding Atas Header</span>
                        <span className="tabular-nums">{sec.headerPadTop}px</span>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={40}
                        value={sec.headerPadTop}
                        onChange={(e) =>
                          updateSection('home_continue', {
                            headerPadTop: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#FFD21E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-zinc-700">
                        <span>Tinggi Bawah Area Kuning</span>
                        <span className="tabular-nums">{sec.headerPadBottom}px</span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={110}
                        value={sec.headerPadBottom}
                        onChange={(e) =>
                          updateSection('home_continue', {
                            headerPadBottom: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#FFD21E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-zinc-700">
                        <span>Tarik Naik Kartu (Overlap)</span>
                        <span className="tabular-nums">{sec.overlapPx}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={84}
                        value={sec.overlapPx}
                        onChange={(e) =>
                          updateSection('home_continue', {
                            overlapPx: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#FFD21E]"
                      />
                    </label>

                    <label className="space-y-1">
                      <div className="flex justify-between text-[11px] font-bold text-zinc-700">
                        <span>Tinggi Minimal Kartu</span>
                        <span className="tabular-nums">{sec.cardMinHeight}px</span>
                      </div>
                      <input
                        type="range"
                        min={68}
                        max={150}
                        value={sec.cardMinHeight}
                        onChange={(e) =>
                          updateSection('home_continue', {
                            cardMinHeight: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#FFD21E]"
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold text-zinc-700">Ukuran Thumbnail:</span>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'sm', label: 'Small (48px)' },
                          { id: 'md', label: 'Medium (64px)' },
                          { id: 'lg', label: 'Large (80px)' },
                        ] as { id: ThumbSize; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateSection('home_continue', { thumbSize: opt.id })}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                            sec.thumbSize === opt.id
                              ? 'bg-zinc-950 text-[#FFD21E] border-zinc-950'
                              : 'bg-white text-zinc-700 border-zinc-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              )}

              {/* Editable Texts */}
              <section className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                  <Type className="w-3.5 h-3.5 text-amber-600" />
                  <span>Teks, Caption & Tulisan Button</span>
                </div>

                {sec.meta.hasBadge && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-zinc-600">Teks Badge / Eyebrow</span>
                    <input
                      type="text"
                      value={sec.badgeText}
                      onChange={(e) =>
                        updateSection(selectedBannerId, { badgeText: e.target.value })
                      }
                      placeholder={sec.meta.defaults.badgeText || 'Optional badge text...'}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-semibold"
                    />
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-zinc-600">Judul (Title)</span>
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) => updateSection(selectedBannerId, { title: e.target.value })}
                    placeholder={sec.meta.defaults.title || 'Auto default title...'}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-bold"
                  />
                </label>

                {!sec.meta.isContinueCourse && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-zinc-600">Caption / Deskripsi</span>
                    <textarea
                      rows={2}
                      value={sec.caption}
                      onChange={(e) => updateSection(selectedBannerId, { caption: e.target.value })}
                      placeholder={sec.meta.defaults.caption || 'Auto default caption...'}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs"
                    />
                  </label>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {sec.meta.hasButton && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-zinc-600">
                        Tulisan Tombol Utama
                      </span>
                      <input
                        type="text"
                        value={sec.primaryButtonText}
                        onChange={(e) =>
                          updateSection(selectedBannerId, { primaryButtonText: e.target.value })
                        }
                        placeholder={sec.meta.defaults.primaryButtonText || 'Button text'}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-bold"
                      />
                    </label>
                  )}

                  {sec.meta.hasSecondary && (
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-zinc-600">
                        Tulisan Tombol / Link Kedua
                      </span>
                      <input
                        type="text"
                        value={sec.secondaryText}
                        onChange={(e) =>
                          updateSection(selectedBannerId, { secondaryText: e.target.value })
                        }
                        placeholder={sec.meta.defaults.secondaryText || 'Secondary label'}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-semibold"
                      />
                    </label>
                  )}
                </div>
              </section>

              {/* Layout Controls */}
              <section className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                  <Layout className="w-3.5 h-3.5 text-amber-600" />
                  <span>Tata Letak & Ukuran</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-zinc-600">Perataan Teks</span>
                    <div className="flex gap-1.5">
                      {(
                        [
                          { id: 'left', icon: AlignLeft, label: 'Left' },
                          { id: 'center', icon: AlignCenter, label: 'Center' },
                          { id: 'right', icon: AlignRight, label: 'Right' },
                        ] as { id: LayoutAlign; icon: React.FC<{ className?: string }>; label: string }[]
                      ).map((a) => {
                        const Icon = a.icon;
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => updateSection(selectedBannerId, { align: a.id })}
                            className={`flex-1 py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 ${
                              sec.align === a.id
                                ? 'bg-zinc-950 text-[#FFD21E] border-zinc-950'
                                : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            <span>{a.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-zinc-600">Padding Container</span>
                    <div className="flex gap-1.5">
                      {(['compact', 'normal', 'spacious'] as LayoutDensity[]).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => updateSection(selectedBannerId, { density: d })}
                          className={`flex-1 py-1.5 rounded-xl border text-[11px] font-bold capitalize ${
                            sec.density === d
                              ? 'bg-zinc-950 text-[#FFD21E] border-zinc-950'
                              : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-zinc-600">Ukuran Judul</span>
                    <div className="flex gap-1.5">
                      {(['sm', 'md', 'lg', 'xl'] as TitleSize[]).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => updateSection(selectedBannerId, { titleSize: sz })}
                          className={`flex-1 py-1.5 rounded-xl border text-[11px] font-bold uppercase ${
                            sec.titleSize === sz
                              ? 'bg-zinc-950 text-[#FFD21E] border-zinc-950'
                              : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                          }`}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-zinc-600">Lengkungan Sudut</span>
                    <div className="flex gap-1.5">
                      {(['xl', '2xl', '3xl'] as LayoutRadius[]).map((rad) => (
                        <button
                          key={rad}
                          type="button"
                          onClick={() => updateSection(selectedBannerId, { radius: rad })}
                          className={`flex-1 py-1.5 rounded-xl border text-[11px] font-bold uppercase ${
                            sec.radius === rad
                              ? 'bg-zinc-950 text-[#FFD21E] border-zinc-950'
                              : 'bg-zinc-50 text-zinc-700 border-zinc-200'
                          }`}
                        >
                          {rad}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {sec.meta.hasIconToggle && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-bold text-zinc-700">
                      Tampilkan Icon / Ilustrasi di Banner
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(selectedBannerId, { showIcon: !sec.showIcon })
                      }
                      className={`px-3 py-1 rounded-full text-[11px] font-extrabold ${
                        sec.showIcon
                          ? 'bg-[#FFD21E] text-zinc-950'
                          : 'bg-zinc-200 text-zinc-700'
                      }`}
                    >
                      {sec.showIcon ? 'ON · Tampil' : 'OFF · Sembunyi'}
                    </button>
                  </div>
                )}
              </section>

              {/* Colors Controls */}
              <section className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                  <Palette className="w-3.5 h-3.5 text-amber-600" />
                  <span>Warna Banner, Teks & Button</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2 flex flex-col gap-1 cursor-pointer">
                    <span className="text-[10px] font-bold text-zinc-600">Background</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={sec.bgColor || '#FFD21E'}
                        onChange={(e) =>
                          updateSection(selectedBannerId, { bgColor: e.target.value })
                        }
                        className="w-7 h-7 rounded-md border border-black/15 p-0 bg-transparent cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-zinc-600">
                        {sec.bgColor || 'Default'}
                      </span>
                    </div>
                  </label>

                  <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2 flex flex-col gap-1 cursor-pointer">
                    <span className="text-[10px] font-bold text-zinc-600">Teks Judul</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        value={sec.textColor || '#141410'}
                        onChange={(e) =>
                          updateSection(selectedBannerId, { textColor: e.target.value })
                        }
                        className="w-7 h-7 rounded-md border border-black/15 p-0 bg-transparent cursor-pointer"
                      />
                      <span className="text-[10px] font-mono text-zinc-600">
                        {sec.textColor || 'Default'}
                      </span>
                    </div>
                  </label>

                  {sec.meta.hasButton && (
                    <>
                      <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2 flex flex-col gap-1 cursor-pointer">
                        <span className="text-[10px] font-bold text-zinc-600">Bg Button</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={sec.buttonBgColor || '#FFD21E'}
                            onChange={(e) =>
                              updateSection(selectedBannerId, { buttonBgColor: e.target.value })
                            }
                            className="w-7 h-7 rounded-md border border-black/15 p-0 bg-transparent cursor-pointer"
                          />
                          <span className="text-[10px] font-mono text-zinc-600">
                            {sec.buttonBgColor || 'Default'}
                          </span>
                        </div>
                      </label>

                      <label className="rounded-xl border border-zinc-200 bg-zinc-50 p-2 flex flex-col gap-1 cursor-pointer">
                        <span className="text-[10px] font-bold text-zinc-600">Teks Button</span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={sec.buttonTextColor || '#141410'}
                            onChange={(e) =>
                              updateSection(selectedBannerId, { buttonTextColor: e.target.value })
                            }
                            className="w-7 h-7 rounded-md border border-black/15 p-0 bg-transparent cursor-pointer"
                          />
                          <span className="text-[10px] font-mono text-zinc-600">
                            {sec.buttonTextColor || 'Default'}
                          </span>
                        </div>
                      </label>
                    </>
                  )}
                </div>

                {/* Quick Background Swatches */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold text-zinc-500">Quick BG:</span>
                  {SECTION_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => updateSection(selectedBannerId, { bgColor: sw.hex })}
                      title={sw.label}
                      className="w-6 h-6 rounded-full border border-black/20 hover:scale-110 transition-transform"
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                  {sec.bgColor && (
                    <button
                      type="button"
                      onClick={() => updateSection(selectedBannerId, { bgColor: '' })}
                      className="text-[10px] font-bold text-zinc-500 hover:underline px-1"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </section>
            </>
          ) : (
            <>
              {/* Learn / Games Card Picker Strip */}
              <div>
                <div className="text-[11px] font-bold text-zinc-500 mb-2">
                  Pilih kartu yang ingin diedit:
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {filteredCards.map((item) => {
                    const cv = getCardVisual(item.id);
                    const selected = item.id === activeCardId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCard(item.id)}
                        className={`relative shrink-0 px-3 py-2 rounded-2xl border text-left transition-all flex items-center gap-2 ${
                          selected
                            ? 'border-[#FFD21E] bg-amber-50 ring-2 ring-[#FFD21E]/40'
                            : 'border-zinc-200 bg-zinc-50 hover:border-zinc-400'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-lg border border-black/15 shrink-0 bg-cover bg-center"
                          style={
                            cv.hasImage
                              ? { backgroundImage: `url(${cv.bgImage})`, backgroundColor: cv.bgColor }
                              : { backgroundColor: cv.bgColor }
                          }
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-zinc-950 whitespace-nowrap">
                            {item.title}
                          </span>
                          <span className="block text-[10px] text-zinc-500 whitespace-nowrap">
                            {item.section === 'learn' ? 'Learn' : 'Games'}
                            {cv.showBadge ? ` · ${cv.badgeText}` : ''}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4 flex items-center gap-4">
                <div className="relative w-36 shrink-0 rounded-2xl bg-white border border-zinc-200 p-3 shadow-xs">
                  {cardVis.showBadge && (
                    <div className="pointer-events-none absolute -top-2.5 -left-2.5 z-10">
                      <NewStarburstBadge
                        label={cardVis.badgeText}
                        bgColor={cardVis.badgeColor}
                        sizeClass="w-9 h-9"
                      />
                    </div>
                  )}
                  <div
                    className="w-full h-16 rounded-xl flex items-center justify-center bg-cover bg-center border border-black/10 overflow-hidden relative"
                    style={
                      cardVis.hasImage
                        ? {
                            backgroundImage: `url(${cardVis.bgImage})`,
                            backgroundColor: cardVis.bgColor,
                          }
                        : { backgroundColor: cardVis.bgColor }
                    }
                  >
                    {cardVis.hasImage && <div className="absolute inset-0 bg-black/20" />}
                    <span className="relative z-10 px-2 py-0.5 rounded-md bg-black/45 text-[#F7F4EC] text-[10px] font-bold">
                      {cardVis.hasImage ? 'IMG' : 'ICON'}
                    </span>
                  </div>
                  <div className="mt-2 font-extrabold text-[11px] text-zinc-950 truncate">
                    {cardVis.meta.title}
                  </div>
                  <div className="text-[10px] font-bold mt-0.5" style={{ color: cardVis.accentColor }}>
                    Open →
                  </div>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-extrabold text-zinc-950 truncate">
                    {cardVis.meta.title}
                  </div>
                  <div className="text-[11px] text-zinc-500">{cardVis.meta.subtitle}</div>
                  {cardVis.isCustomized && (
                    <button
                      type="button"
                      onClick={() => {
                        resetCard(activeCardId);
                        setUrlInput('');
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-zinc-900 text-[11px] font-bold"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset kartu ini</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 1. Background Color */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                    <Palette className="w-3.5 h-3.5 text-amber-600" />
                    <span>Background Warna Icon</span>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-600 cursor-pointer">
                    <span>Custom Hex</span>
                    <input
                      type="color"
                      value={cardVis.bgColor}
                      onChange={(e) => updateCard(activeCardId, { bgColor: e.target.value })}
                      className="w-7 h-7 rounded-lg cursor-pointer border border-zinc-300 bg-transparent p-0"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {BG_COLOR_PRESETS.map((swatch) => {
                    const active = cardVis.bgColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => updateCard(activeCardId, { bgColor: swatch.hex })}
                        title={swatch.label}
                        className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all ${
                          active
                            ? 'border-[#FFD21E] ring-2 ring-[#FFD21E]/40'
                            : 'border-zinc-200 hover:border-zinc-400'
                        }`}
                      >
                        <span
                          className="w-full h-6 rounded-lg border border-black/15"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <span className="text-[9px] font-bold text-zinc-600 truncate w-full text-center">
                          {swatch.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 2. Custom Background Image */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                    <span>Background Gambar Custom (Opsional)</span>
                  </div>
                  {cardVis.hasImage && (
                    <button
                      type="button"
                      onClick={() => {
                        updateCard(activeCardId, { bgImage: '' });
                        setUrlInput('');
                      }}
                      className="text-[11px] font-bold text-rose-600 hover:underline flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus Gambar</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-[#FFD21E] text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Gambar</span>
                  </button>

                  <div className="flex-1 min-w-[200px] flex gap-1.5">
                    <input
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="Atau tempel URL gambar https://..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-200 text-xs focus:outline-none focus:border-[#FFD21E]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyUrl}
                      className="px-3 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold shrink-0"
                    >
                      Pakai
                    </button>
                  </div>
                </div>
                {uploadError && (
                  <p className="text-[11px] font-semibold text-rose-600">{uploadError}</p>
                )}
              </section>

              {/* 3. Badge NEW / Custom Label */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                    <Tag className="w-3.5 h-3.5 text-amber-600" />
                    <span>Badge Starburst (NEW / HOT / Custom)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateCard(activeCardId, { showBadge: !cardVis.showBadge })}
                    className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-colors ${
                      cardVis.showBadge
                        ? 'bg-[#FFD21E] text-zinc-950'
                        : 'bg-zinc-200 text-zinc-700'
                    }`}
                  >
                    {cardVis.showBadge ? 'ON · Tampil' : 'OFF · Sembunyi'}
                  </button>
                </div>

                {cardVis.showBadge && (
                  <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={6}
                        value={cardVis.badgeText}
                        onChange={(e) =>
                          updateCard(activeCardId, { badgeText: e.target.value.toUpperCase() })
                        }
                        placeholder="NEW"
                        className="w-28 px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-xs font-extrabold uppercase tracking-wider"
                      />
                      {['NEW', 'HOT', 'TOP', 'BETA', 'PRO'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateCard(activeCardId, { badgeText: preset })}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border ${
                            cardVis.badgeText === preset
                              ? 'bg-[#FFD21E] border-[#FFD21E] text-zinc-950'
                              : 'bg-white border-zinc-200 text-zinc-700'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-zinc-500">Warna Badge:</span>
                      {BADGE_COLOR_PRESETS.map((swatch) => (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => updateCard(activeCardId, { badgeColor: swatch.hex })}
                          title={swatch.label}
                          className={`w-7 h-7 rounded-full border-2 transition-transform ${
                            cardVis.badgeColor.toLowerCase() === swatch.hex.toLowerCase()
                              ? 'border-[#FFD21E] scale-110'
                              : 'border-black/20'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      ))}
                      <input
                        type="color"
                        value={cardVis.badgeColor}
                        onChange={(e) => updateCard(activeCardId, { badgeColor: e.target.value })}
                        className="w-7 h-7 rounded-lg cursor-pointer border border-zinc-300 bg-transparent p-0"
                      />
                    </div>
                  </div>
                )}
              </section>

              {/* 4. Accent Link Color */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-zinc-950">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Warna Teks Link / Aksi</span>
                  </div>
                  <input
                    type="color"
                    value={cardVis.accentColor}
                    onChange={(e) => updateCard(activeCardId, { accentColor: e.target.value })}
                    className="w-7 h-7 rounded-lg cursor-pointer border border-zinc-300 bg-transparent p-0"
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {ACCENT_COLOR_PRESETS.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => updateCard(activeCardId, { accentColor: swatch.hex })}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                        cardVis.accentColor.toLowerCase() === swatch.hex.toLowerCase()
                          ? 'border-[#FFD21E] bg-amber-50'
                          : 'border-zinc-200 bg-zinc-50'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      <span>{swatch.label}</span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] font-medium text-zinc-500">
            Perubahan langsung tersimpan otomatis di perangkat ini.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#FFD21E] text-zinc-950 text-xs font-extrabold"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
