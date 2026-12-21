import { useCallback, useEffect, useState } from 'react';

export type EditableCardId =
  | 'learn_kana'
  | 'learn_kanji'
  | 'learn_finder'
  | 'learn_tracing'
  | 'learn_dictionary'
  | 'game_flashcards'
  | 'game_duckhunt'
  | 'game_tiles'
  | 'game_sound'
  | 'game_tracing'
  | 'game_theatre';

export interface CardUiConfig {
  bgColor?: string;
  bgImage?: string;
  accentColor?: string;
  showBadge?: boolean;
  badgeText?: string;
  badgeColor?: string;
}

export type UiConfigMap = Partial<Record<EditableCardId, CardUiConfig>>;

export interface EditableCardMeta {
  id: EditableCardId;
  section: 'learn' | 'games';
  title: string;
  subtitle: string;
  defaultBgLight: string;
  defaultBgDark: string;
  defaultAccentLight: string;
  defaultAccentDark: string;
  defaultShowBadge: boolean;
  defaultBadgeText: string;
  defaultBadgeColor: string;
}

export const EDITABLE_CARDS: EditableCardMeta[] = [
  // Learn Cards (Light Mode restored to exact original Tailwind hues)
  {
    id: 'learn_kana',
    section: 'learn',
    title: 'Hiragana & Katakana',
    subtitle: 'Learn · Kana Charts',
    defaultBgLight: '#FFFBEB',
    defaultBgDark: '#262212',
    defaultAccentLight: '#B45309',
    defaultAccentDark: '#FFD21E',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'learn_kanji',
    section: 'learn',
    title: 'Kanji Library (N5–N1)',
    subtitle: 'Learn · Kun/On & Jukugo',
    defaultBgLight: '#F0F9FF',
    defaultBgDark: '#23221B',
    defaultAccentLight: '#0369A1',
    defaultAccentDark: '#F7F4EC',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'learn_finder',
    section: 'learn',
    title: 'Kanji Finder',
    subtitle: 'Learn · Camera & Draw',
    defaultBgLight: '#FFF1F2',
    defaultBgDark: '#2B281E',
    defaultAccentLight: '#BE123C',
    defaultAccentDark: '#FFD21E',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'learn_tracing',
    section: 'learn',
    title: 'Stroke Order Tracing',
    subtitle: 'Learn · KanjiVG Canvas',
    defaultBgLight: '#ECFDF5',
    defaultBgDark: '#1F1E18',
    defaultAccentLight: '#047857',
    defaultAccentDark: '#CFC8B6',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'learn_dictionary',
    section: 'learn',
    title: 'Word, Jukugo & Grammar Library',
    subtitle: 'Learn · 7,800+ Words',
    defaultBgLight: '#F5F3FF',
    defaultBgDark: '#262212',
    defaultAccentLight: '#6D28D9',
    defaultAccentDark: '#FFD21E',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  // Games Cards (Light Mode restored to exact original Tailwind hues)
  {
    id: 'game_flashcards',
    section: 'games',
    title: 'Kanji Flashcards',
    subtitle: 'Games · Kun/On & Romaji',
    defaultBgLight: '#FFFBEB',
    defaultBgDark: '#262212',
    defaultAccentLight: '#B45309',
    defaultAccentDark: '#FFD21E',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'game_duckhunt',
    section: 'games',
    title: 'Kanji Duck Hunt',
    subtitle: 'Games · Arcade Shooter',
    defaultBgLight: '#F0F9FF',
    defaultBgDark: '#23221B',
    defaultAccentLight: '#0369A1',
    defaultAccentDark: '#F7F4EC',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'game_tiles',
    section: 'games',
    title: 'Kanji Tiles',
    subtitle: 'Games · Match Pairs',
    defaultBgLight: '#FAF5FF',
    defaultBgDark: '#1F1E18',
    defaultAccentLight: '#7E22CE',
    defaultAccentDark: '#FFD21E',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'game_sound',
    section: 'games',
    title: 'Sound Quiz',
    subtitle: 'Games · Listen & Guess',
    defaultBgLight: '#EEF2FF',
    defaultBgDark: '#2B281E',
    defaultAccentLight: '#4338CA',
    defaultAccentDark: '#CFC8B6',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'game_tracing',
    section: 'games',
    title: 'Stroke Order Tracing',
    subtitle: 'Games · 3-Star Practice',
    defaultBgLight: '#ECFDF5',
    defaultBgDark: '#23221B',
    defaultAccentLight: '#047857',
    defaultAccentDark: '#FFD21E',
    defaultShowBadge: false,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
  {
    id: 'game_theatre',
    section: 'games',
    title: 'Theatre',
    subtitle: 'Games · Video Immersion',
    defaultBgLight: '#F4F4F5',
    defaultBgDark: '#262212',
    defaultAccentLight: '#E11D48',
    defaultAccentDark: '#FFD21E',
    defaultShowBadge: true,
    defaultBadgeText: 'NEW',
    defaultBadgeColor: '#EF4444',
  },
];

export const EDITABLE_CARD_MAP: Record<EditableCardId, EditableCardMeta> = EDITABLE_CARDS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EditableCardId, EditableCardMeta>
);

export const BG_COLOR_PRESETS = [
  { label: 'Obsidian', hex: '#141410' },
  { label: 'Charcoal', hex: '#23221B' },
  { label: 'Dark Cream', hex: '#262212' },
  { label: 'Marigold', hex: '#FFD21E' },
  { label: 'Butter Cream', hex: '#FFF7D6' },
  { label: 'Warm Sand', hex: '#EAE4D4' },
  { label: 'Ivory', hex: '#F4F1E8' },
  { label: 'Pure White', hex: '#FFFFFF' },
];

export const ACCENT_COLOR_PRESETS = [
  { label: 'Marigold', hex: '#FFD21E' },
  { label: 'Deep Gold', hex: '#92400E' },
  { label: 'Cream', hex: '#CFC8B6' },
  { label: 'White', hex: '#F7F4EC' },
  { label: 'Obsidian', hex: '#18181B' },
  { label: 'Coral', hex: '#EF4444' },
];

export const BADGE_COLOR_PRESETS = [
  { label: 'Red', hex: '#EF4444' },
  { label: 'Marigold', hex: '#FFD21E' },
  { label: 'Obsidian', hex: '#141410' },
  { label: 'Amber', hex: '#F59E0B' },
  { label: 'Cream', hex: '#F7F4EC' },
];

const STORAGE_KEY = 'nihongoflash_ui_config_v1';
const CHANGE_EVENT = 'nihongoflash-ui-config-change';

export function readUiConfig(): UiConfigMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as UiConfigMap;
  } catch {
    return {};
  }
}

export function writeUiConfig(next: UiConfigMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors gracefully; event still updates live view
  }
  window.dispatchEvent(new CustomEvent<UiConfigMap>(CHANGE_EVENT, { detail: next }));
}

export function detectDarkTheme(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

export function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => detectDarkTheme());

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(detectDarkTheme());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    setIsDark(detectDarkTheme());
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export function useUiCustomizer() {
  const [config, setConfig] = useState<UiConfigMap>(() => readUiConfig());
  const isDark = useIsDarkTheme();

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const customEv = ev as CustomEvent<UiConfigMap>;
      setConfig(customEv.detail ?? readUiConfig());
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) {
        setConfig(readUiConfig());
      }
    };
    window.addEventListener(CHANGE_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateCard = useCallback((id: EditableCardId, patch: Partial<CardUiConfig>) => {
    const current = readUiConfig();
    const merged: CardUiConfig = { ...(current[id] ?? {}), ...patch };
    const next: UiConfigMap = { ...current, [id]: merged };
    setConfig(next);
    writeUiConfig(next);
  }, []);

  const resetCard = useCallback((id: EditableCardId) => {
    const current = readUiConfig();
    const next: UiConfigMap = { ...current };
    delete next[id];
    setConfig(next);
    writeUiConfig(next);
  }, []);

  const resetAll = useCallback(() => {
    setConfig({});
    writeUiConfig({});
  }, []);

  const getCardVisual = useCallback(
    (id: EditableCardId) => {
      const meta = EDITABLE_CARD_MAP[id];
      const override = config[id];
      const bgColor = override?.bgColor?.trim() || (isDark ? meta.defaultBgDark : meta.defaultBgLight);
      const bgImage = override?.bgImage?.trim() || '';
      const accentColor =
        override?.accentColor?.trim() || (isDark ? meta.defaultAccentDark : meta.defaultAccentLight);
      const showBadge =
        typeof override?.showBadge === 'boolean' ? override.showBadge : meta.defaultShowBadge;
      const badgeText = (override?.badgeText ?? meta.defaultBadgeText).trim().toUpperCase() || 'NEW';
      const badgeColor = override?.badgeColor?.trim() || meta.defaultBadgeColor;
      const isCustomized = Boolean(override && Object.keys(override).length > 0);

      return {
        meta,
        bgColor,
        bgImage,
        hasImage: Boolean(bgImage),
        accentColor,
        showBadge,
        badgeText,
        badgeColor,
        isCustomized,
      };
    },
    [config, isDark]
  );

  return {
    config,
    isDark,
    updateCard,
    resetCard,
    resetAll,
    getCardVisual,
  };
}

export function resizeImageToDataUrl(file: File, maxDim = 560): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Empty image data.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/webp', 0.82));
        } catch {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
