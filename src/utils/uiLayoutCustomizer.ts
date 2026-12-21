import { useCallback, useEffect, useState } from 'react';

export type EditableSectionId =
  | 'home_continue'
  | 'home_hero_desktop'
  | 'learn_hero'
  | 'games_hero'
  | 'exams_hero'
  | 'quiz_session_card';

export type LayoutAlign = 'left' | 'center' | 'right';
export type LayoutDensity = 'compact' | 'normal' | 'spacious';
export type LayoutRadius = 'xl' | '2xl' | '3xl';
export type TitleSize = 'sm' | 'md' | 'lg' | 'xl';
export type ThumbSize = 'sm' | 'md' | 'lg';

export interface SectionUiOverride {
  // Editable Texts
  badgeText?: string;
  title?: string;
  caption?: string;
  primaryButtonText?: string;
  secondaryText?: string;
  // Colors (empty = follow active Light/Dark theme default)
  bgColor?: string;
  textColor?: string;
  captionColor?: string;
  badgeBgColor?: string;
  badgeTextColor?: string;
  buttonBgColor?: string;
  buttonTextColor?: string;
  // Layout & Structure
  align?: LayoutAlign;
  density?: LayoutDensity;
  radius?: LayoutRadius;
  titleSize?: TitleSize;
  showIcon?: boolean;
  // Fine-grained Continue Course geometry sliders
  headerPadTop?: number;
  headerPadBottom?: number;
  overlapPx?: number;
  cardMinHeight?: number;
  thumbSize?: ThumbSize;
}

export type SectionUiMap = Partial<Record<EditableSectionId, SectionUiOverride>>;

export interface EditableSectionMeta {
  id: EditableSectionId;
  label: string;
  group: string;
  hasBadge: boolean;
  hasButton: boolean;
  hasSecondary: boolean;
  hasIconToggle: boolean;
  isContinueCourse?: boolean;
  defaults: {
    badgeText: string;
    title: string;
    caption: string;
    primaryButtonText: string;
    secondaryText: string;
    align: LayoutAlign;
    density: LayoutDensity;
    radius: LayoutRadius;
    titleSize: TitleSize;
    showIcon: boolean;
    headerPadTop?: number;
    headerPadBottom?: number;
    overlapPx?: number;
    cardMinHeight?: number;
    thumbSize?: ThumbSize;
  };
}

export const EDITABLE_SECTIONS: EditableSectionMeta[] = [
  {
    id: 'home_continue',
    label: 'Continue Course (Home)',
    group: 'Home Mobile',
    hasBadge: false,
    hasButton: true,
    hasSecondary: true,
    hasIconToggle: false,
    isContinueCourse: true,
    defaults: {
      badgeText: '',
      title: 'Continue Course',
      caption: '',
      primaryButtonText: 'Start',
      secondaryText: 'view all',
      align: 'left',
      density: 'compact',
      radius: '3xl',
      titleSize: 'sm',
      showIcon: true,
      headerPadTop: 18,
      headerPadBottom: 62,
      overlapPx: 48,
      cardMinHeight: 92,
      thumbSize: 'md',
    },
  },
  {
    id: 'learn_hero',
    label: 'Learn Title Banner',
    group: 'Learn',
    hasBadge: true,
    hasButton: false,
    hasSecondary: false,
    hasIconToggle: true,
    defaults: {
      badgeText: 'Separated Study Hub',
      title: 'Learn Japanese Scripts',
      caption:
        'Choose Hiragana & Katakana charts, browse the N5–N1 Kanji Library, search 7,800+ words & grammar, snap or draw with Kanji Finder, or trace stroke order.',
      primaryButtonText: '',
      secondaryText: '',
      align: 'left',
      density: 'normal',
      radius: '3xl',
      titleSize: 'lg',
      showIcon: true,
    },
  },
  {
    id: 'games_hero',
    label: 'Games Title Banner',
    group: 'Games',
    hasBadge: true,
    hasButton: true,
    hasSecondary: false,
    hasIconToggle: true,
    defaults: {
      badgeText: 'Interactive Arcade',
      title: 'Japanese Games',
      caption:
        'Master Kun/On readings, shoot matching Kanji ducks, or earn 3 stars tracing official Japanese strokes.',
      primaryButtonText: 'Quick Play Duck Hunt',
      secondaryText: '',
      align: 'left',
      density: 'normal',
      radius: '3xl',
      titleSize: 'lg',
      showIcon: true,
    },
  },
  {
    id: 'exams_hero',
    label: 'Exams / Quiz Header',
    group: 'Quiz & Exams',
    hasBadge: false,
    hasButton: true,
    hasSecondary: false,
    hasIconToggle: false,
    defaults: {
      badgeText: '',
      title: 'JLPT Exam & Practice',
      caption: 'yentownj/jlpt-study-guide (250 Daily + 1,007 Past Exams)',
      primaryButtonText: 'Import JSON',
      secondaryText: '',
      align: 'left',
      density: 'normal',
      radius: '2xl',
      titleSize: 'md',
      showIcon: true,
    },
  },
  {
    id: 'quiz_session_card',
    label: 'Quiz Session Banner',
    group: 'Quiz & Exams',
    hasBadge: true,
    hasButton: true,
    hasSecondary: false,
    hasIconToggle: false,
    defaults: {
      badgeText: '',
      title: '',
      caption: '',
      primaryButtonText: 'Start Quiz Session',
      secondaryText: '',
      align: 'left',
      density: 'normal',
      radius: '3xl',
      titleSize: 'lg',
      showIcon: true,
    },
  },
  {
    id: 'home_hero_desktop',
    label: 'Desktop Home Hero',
    group: 'Home Desktop',
    hasBadge: false,
    hasButton: true,
    hasSecondary: true,
    hasIconToggle: false,
    defaults: {
      badgeText: '',
      title: 'Master JLPT N5 through N1 with live open-source Japanese curricula',
      caption:
        'Study structured OpenJLPT units, explore KanjiAPI.dev readings & Jukugo compounds, train reflexes in Kanji Duck Hunt, or edit materials inside the separated CMS Studio.',
      primaryButtonText: 'Learn Japanese Scripts',
      secondaryText: 'Open CMS Studio',
      align: 'left',
      density: 'normal',
      radius: '3xl',
      titleSize: 'xl',
      showIcon: true,
    },
  },
];

export const EDITABLE_SECTION_MAP: Record<EditableSectionId, EditableSectionMeta> =
  EDITABLE_SECTIONS.reduce(
    (acc, s) => {
      acc[s.id] = s;
      return acc;
    },
    {} as Record<EditableSectionId, EditableSectionMeta>
  );

const STORAGE_KEY = 'nihongoflash_ui_layout_v1';
const CHANGE_EVENT = 'nihongoflash-ui-layout-change';

export function readSectionUiMap(): SectionUiMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as SectionUiMap;
  } catch {
    return {};
  }
}

export function writeSectionUiMap(next: SectionUiMap): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota error
  }
  window.dispatchEvent(new CustomEvent<SectionUiMap>(CHANGE_EVENT, { detail: next }));
}

export function densityPaddingClass(density: LayoutDensity, kind: 'hero' | 'compact'): string {
  if (kind === 'compact') {
    if (density === 'compact') return 'p-3';
    if (density === 'spacious') return 'p-6';
    return 'p-4';
  }
  if (density === 'compact') return 'p-3.5 sm:p-4';
  if (density === 'spacious') return 'p-7 sm:p-8';
  return 'p-5 sm:p-6';
}

export function radiusClass(radius: LayoutRadius): string {
  if (radius === 'xl') return 'rounded-xl';
  if (radius === '2xl') return 'rounded-2xl';
  return 'rounded-3xl';
}

export function titleSizeClass(size: TitleSize): string {
  if (size === 'sm') return 'text-sm sm:text-base';
  if (size === 'md') return 'text-base sm:text-lg';
  if (size === 'xl') return 'text-2xl sm:text-3xl';
  return 'text-xl sm:text-2xl';
}

export function alignClass(align: LayoutAlign): string {
  if (align === 'center') return 'text-center items-center';
  if (align === 'right') return 'text-right items-end';
  return 'text-left items-start';
}

export function useUiLayoutCustomizer() {
  const [map, setMap] = useState<SectionUiMap>(() => readSectionUiMap());

  useEffect(() => {
    const handleCustom = (ev: Event) => {
      const customEv = ev as CustomEvent<SectionUiMap>;
      setMap(customEv.detail ?? readSectionUiMap());
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === STORAGE_KEY) {
        setMap(readSectionUiMap());
      }
    };
    window.addEventListener(CHANGE_EVENT, handleCustom);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleCustom);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const updateSection = useCallback(
    (id: EditableSectionId, patch: Partial<SectionUiOverride>) => {
      const current = readSectionUiMap();
      const next: SectionUiMap = {
        ...current,
        [id]: { ...(current[id] ?? {}), ...patch },
      };
      setMap(next);
      writeSectionUiMap(next);
    },
    []
  );

  const resetSection = useCallback((id: EditableSectionId) => {
    const current = readSectionUiMap();
    const next: SectionUiMap = { ...current };
    delete next[id];
    setMap(next);
    writeSectionUiMap(next);
  }, []);

  const resetAllSections = useCallback(() => {
    setMap({});
    writeSectionUiMap({});
  }, []);

  const getSection = useCallback(
    (id: EditableSectionId) => {
      const meta = EDITABLE_SECTION_MAP[id];
      const ov = map[id] ?? {};
      return {
        meta,
        raw: ov,
        isCustomized: Object.keys(ov).length > 0,
        badgeText: ov.badgeText !== undefined ? ov.badgeText : meta.defaults.badgeText,
        title: ov.title !== undefined ? ov.title : meta.defaults.title,
        caption: ov.caption !== undefined ? ov.caption : meta.defaults.caption,
        primaryButtonText:
          ov.primaryButtonText !== undefined
            ? ov.primaryButtonText
            : meta.defaults.primaryButtonText,
        secondaryText:
          ov.secondaryText !== undefined ? ov.secondaryText : meta.defaults.secondaryText,
        bgColor: ov.bgColor || '',
        textColor: ov.textColor || '',
        captionColor: ov.captionColor || '',
        badgeBgColor: ov.badgeBgColor || '',
        badgeTextColor: ov.badgeTextColor || '',
        buttonBgColor: ov.buttonBgColor || '',
        buttonTextColor: ov.buttonTextColor || '',
        align: ov.align ?? meta.defaults.align,
        density: ov.density ?? meta.defaults.density,
        radius: ov.radius ?? meta.defaults.radius,
        titleSize: ov.titleSize ?? meta.defaults.titleSize,
        showIcon: ov.showIcon !== undefined ? ov.showIcon : meta.defaults.showIcon,
        headerPadTop: ov.headerPadTop ?? meta.defaults.headerPadTop ?? 18,
        headerPadBottom: ov.headerPadBottom ?? meta.defaults.headerPadBottom ?? 62,
        overlapPx: ov.overlapPx ?? meta.defaults.overlapPx ?? 48,
        cardMinHeight: ov.cardMinHeight ?? meta.defaults.cardMinHeight ?? 92,
        thumbSize: ov.thumbSize ?? meta.defaults.thumbSize ?? 'md',
      };
    },
    [map]
  );

  return {
    map,
    updateSection,
    resetSection,
    resetAllSections,
    getSection,
  };
}
