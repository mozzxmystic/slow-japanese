import React from 'react';

export type PictureId =
  | 'drink'
  | 'food'
  | 'clothes'
  | 'train'
  | 'car'
  | 'bus'
  | 'bicycle'
  | 'book'
  | 'phone'
  | 'clock'
  | 'umbrella'
  | 'sun'
  | 'house'
  | 'school'
  | 'hospital'
  | 'bag'
  | 'shoes'
  | 'money'
  | 'ticket'
  | 'key'
  | 'cup'
  | 'plate'
  | 'knife';

export const PICTURE_LABELS: Record<PictureId, { ja: string; romaji: string; en: string }> = {
  drink: { ja: 'のみもの', romaji: 'nomimono', en: 'Drink' },
  food: { ja: 'たべもの', romaji: 'tabemono', en: 'Food' },
  clothes: { ja: 'ふく', romaji: 'fuku', en: 'Clothes' },
  train: { ja: 'でんしゃ', romaji: 'densha', en: 'Train' },
  car: { ja: 'くるま', romaji: 'kuruma', en: 'Car' },
  bus: { ja: 'バス', romaji: 'basu', en: 'Bus' },
  bicycle: { ja: 'じてんしゃ', romaji: 'jitensha', en: 'Bicycle' },
  book: { ja: 'ほん', romaji: 'hon', en: 'Book' },
  phone: { ja: 'でんわ', romaji: 'denwa', en: 'Phone' },
  clock: { ja: 'とけい', romaji: 'tokei', en: 'Clock' },
  umbrella: { ja: 'かさ', romaji: 'kasa', en: 'Umbrella' },
  sun: { ja: 'はれ', romaji: 'hare', en: 'Sunny' },
  house: { ja: 'いえ', romaji: 'ie', en: 'House' },
  school: { ja: 'がっこう', romaji: 'gakkou', en: 'School' },
  hospital: { ja: 'びょういん', romaji: 'byouin', en: 'Hospital' },
  bag: { ja: 'かばん', romaji: 'kaban', en: 'Bag' },
  shoes: { ja: 'くつ', romaji: 'kutsu', en: 'Shoes' },
  money: { ja: 'おかね', romaji: 'okane', en: 'Money' },
  ticket: { ja: 'きっぷ', romaji: 'kippu', en: 'Ticket' },
  key: { ja: 'かぎ', romaji: 'kagi', en: 'Key' },
  cup: { ja: 'かみコップ', romaji: 'kamikoppu', en: 'Paper cup' },
  plate: { ja: 'おさら', romaji: 'osara', en: 'Plate' },
  knife: { ja: 'ナイフ', romaji: 'naifu', en: 'Cake knife' },
};

export const ListeningPictureArt: React.FC<{ id: PictureId; className?: string }> = ({
  id,
  className = 'w-20 h-20',
}) => {
  const stroke = '#18181B';
  switch (id) {
    case 'drink':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path d="M44 12 L52 10 L46 32" stroke={stroke} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 28 H58 L52 68 H28 Z" fill="#FFFFFF" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <path d="M25 40 H55 L52 66 H28 Z" fill="#38BDF8" />
          <rect x="20" y="24" width="40" height="6" rx="3" fill="#FFD21E" stroke={stroke} strokeWidth="2.5" />
          <circle cx="36" cy="52" r="3" fill="#E0F2FE" />
          <circle cx="46" cy="58" r="2.2" fill="#E0F2FE" />
        </svg>
      );
    case 'food':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path d="M26 24 C26 18 30 16 28 11" stroke="#A1A1AA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M40 22 C40 16 44 14 42 9" stroke="#A1A1AA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M54 24 C54 18 58 16 56 11" stroke="#A1A1AA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M16 38 H64 C64 56 54 64 40 64 C26 64 16 56 16 38 Z" fill="#FFD21E" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <ellipse cx="40" cy="38" rx="24" ry="7" fill="#FEF3C7" stroke={stroke} strokeWidth="3" />
          <path d="M25 38 C30 33 36 33 40 38 C45 33 50 33 55 38" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
          <path d="M29 64 H51 V69 H29 Z" fill="#F59E0B" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" />
          <line x1="52" y1="26" x2="66" y2="16" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          <line x1="56" y1="30" x2="69" y2="21" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'clothes':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path
            d="M28 16 L12 28 L20 40 L26 36 V66 H54 V36 L60 40 L68 28 L52 16 C48 22 32 22 28 16 Z"
            fill="#FDE047"
            stroke={stroke}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M28 16 C33 25 47 25 52 16" stroke={stroke} strokeWidth="2.5" />
          <circle cx="40" cy="34" r="2.2" fill={stroke} />
          <circle cx="40" cy="44" r="2.2" fill={stroke} />
        </svg>
      );
    case 'train':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <rect x="18" y="14" width="44" height="44" rx="10" fill="#FFFFFF" stroke={stroke} strokeWidth="3" />
          <rect x="18" y="42" width="44" height="8" fill="#FFD21E" />
          <rect x="24" y="21" width="14" height="15" rx="3" fill="#BAE6FD" stroke={stroke} strokeWidth="2.5" />
          <rect x="42" y="21" width="14" height="15" rx="3" fill="#BAE6FD" stroke={stroke} strokeWidth="2.5" />
          <circle cx="27" cy="52" r="3" fill="#F59E0B" />
          <circle cx="53" cy="52" r="3" fill="#F59E0B" />
          <line x1="28" y1="58" x2="20" y2="68" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="52" y1="58" x2="60" y2="68" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="20" y1="65" x2="60" y2="65" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'car':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path d="M18 42 L26 24 H54 L62 42 Z" fill="#BAE6FD" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <rect x="10" y="40" width="60" height="18" rx="6" fill="#FFD21E" stroke={stroke} strokeWidth="3" />
          <circle cx="24" cy="58" r="8" fill="#3F3F46" stroke={stroke} strokeWidth="2.5" />
          <circle cx="24" cy="58" r="3" fill="#FFFFFF" />
          <circle cx="56" cy="58" r="8" fill="#3F3F46" stroke={stroke} strokeWidth="2.5" />
          <circle cx="56" cy="58" r="3" fill="#FFFFFF" />
          <line x1="40" y1="24" x2="40" y2="40" stroke={stroke} strokeWidth="2.5" />
        </svg>
      );
    case 'bus':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <rect x="12" y="18" width="56" height="38" rx="7" fill="#10B981" stroke={stroke} strokeWidth="3" />
          <rect x="18" y="25" width="12" height="14" rx="2" fill="#E0F2FE" stroke={stroke} strokeWidth="2" />
          <rect x="34" y="25" width="12" height="14" rx="2" fill="#E0F2FE" stroke={stroke} strokeWidth="2" />
          <rect x="50" y="25" width="12" height="14" rx="2" fill="#E0F2FE" stroke={stroke} strokeWidth="2" />
          <rect x="12" y="44" width="56" height="6" fill="#FFD21E" />
          <circle cx="24" cy="58" r="7" fill="#3F3F46" stroke={stroke} strokeWidth="2.5" />
          <circle cx="56" cy="58" r="7" fill="#3F3F46" stroke={stroke} strokeWidth="2.5" />
        </svg>
      );
    case 'bicycle':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="21" cy="54" r="13" fill="#FFFFFF" stroke={stroke} strokeWidth="3" />
          <circle cx="59" cy="54" r="13" fill="#FFFFFF" stroke={stroke} strokeWidth="3" />
          <path d="M21 54 L35 34 H51 L59 54 M35 34 L41 54 H21 M51 34 L48 25 H56" stroke="#2563EB" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="29" y1="29" x2="39" y2="29" stroke={stroke} strokeWidth="4" strokeLinecap="round" />
          <circle cx="41" cy="54" r="3.5" fill="#FFD21E" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'book':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <rect x="18" y="12" width="44" height="56" rx="4" fill="#3B82F6" stroke={stroke} strokeWidth="3" />
          <rect x="24" y="12" width="6" height="56" fill="#1D4ED8" />
          <rect x="34" y="24" width="20" height="12" rx="2" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
          <line x1="34" y1="45" x2="54" y2="45" stroke="#DBEAFE" strokeWidth="3" strokeLinecap="round" />
          <line x1="34" y1="53" x2="49" y2="53" stroke="#DBEAFE" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'phone':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <rect x="23" y="10" width="34" height="60" rx="7" fill="#27272A" stroke={stroke} strokeWidth="3" />
          <rect x="28" y="18" width="24" height="40" rx="3" fill="#E0F2FE" />
          <circle cx="40" cy="64" r="2.8" fill="#FFD21E" />
          <rect x="33" y="26" width="14" height="8" rx="2" fill="#FFD21E" />
          <line x1="33" y1="40" x2="47" y2="40" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="33" y1="47" x2="43" y2="47" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'clock':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="40" cy="40" r="26" fill="#FFFFFF" stroke={stroke} strokeWidth="3.5" />
          <circle cx="40" cy="40" r="21" fill="#FFFDF5" stroke="#FFD21E" strokeWidth="3" />
          <line x1="40" y1="40" x2="40" y2="25" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <line x1="40" y1="40" x2="52" y2="44" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
          <circle cx="40" cy="40" r="3" fill={stroke} />
          <circle cx="40" cy="20" r="1.5" fill={stroke} />
          <circle cx="60" cy="40" r="1.5" fill={stroke} />
          <circle cx="40" cy="60" r="1.5" fill={stroke} />
          <circle cx="20" cy="40" r="1.5" fill={stroke} />
        </svg>
      );
    case 'umbrella':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path d="M12 42 C14 22 26 14 40 14 C54 14 66 22 68 42 Z" fill="#FB7185" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <path d="M40 14 C32 22 29 31 28 42 M40 14 C48 22 51 31 52 42" stroke={stroke} strokeWidth="2.5" />
          <line x1="40" y1="42" x2="40" y2="62" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M40 62 C40 67 32 67 32 62" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'sun':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="40" cy="40" r="16" fill="#FFD21E" stroke={stroke} strokeWidth="3" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = 40 + Math.cos(rad) * 21;
            const y1 = 40 + Math.sin(rad) * 21;
            const x2 = 40 + Math.cos(rad) * 29;
            const y2 = 40 + Math.sin(rad) * 29;
            return (
              <line key={deg} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#F59E0B" strokeWidth="4" strokeLinecap="round" />
            );
          })}
        </svg>
      );
    case 'house':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path d="M12 38 L40 14 L68 38 Z" fill="#F97316" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <rect x="20" y="38" width="40" height="28" fill="#FEF3C7" stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
          <rect x="34" y="48" width="12" height="18" rx="1.5" fill="#92400E" stroke={stroke} strokeWidth="2.5" />
          <rect x="25" y="44" width="6" height="6" fill="#BAE6FD" stroke={stroke} strokeWidth="2" />
          <rect x="49" y="44" width="6" height="6" fill="#BAE6FD" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'school':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <rect x="12" y="32" width="56" height="34" fill="#FFFFFF" stroke={stroke} strokeWidth="3" />
          <rect x="30" y="18" width="20" height="48" fill="#FFF7D6" stroke={stroke} strokeWidth="3" />
          <circle cx="40" cy="28" r="5" fill="#FFFFFF" stroke={stroke} strokeWidth="2" />
          <line x1="40" y1="28" x2="40" y2="25" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <line x1="40" y1="28" x2="42.5" y2="28" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <rect x="18" y="40" width="8" height="8" fill="#BAE6FD" stroke={stroke} strokeWidth="2" />
          <rect x="54" y="40" width="8" height="8" fill="#BAE6FD" stroke={stroke} strokeWidth="2" />
          <rect x="35" y="52" width="10" height="14" fill="#F59E0B" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'hospital':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <rect x="18" y="16" width="44" height="50" rx="4" fill="#FFFFFF" stroke={stroke} strokeWidth="3" />
          <rect x="36" y="23" width="8" height="20" rx="1.5" fill="#EF4444" />
          <rect x="30" y="29" width="20" height="8" rx="1.5" fill="#EF4444" />
          <rect x="33" y="50" width="14" height="16" fill="#BAE6FD" stroke={stroke} strokeWidth="2.5" />
          <line x1="12" y1="66" x2="68" y2="66" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'bag':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path d="M29 28 V21 C29 16 33 14 40 14 C47 14 51 16 51 21 V28" stroke={stroke} strokeWidth="3.5" strokeLinecap="round" />
          <rect x="14" y="28" width="52" height="36" rx="7" fill="#D97706" stroke={stroke} strokeWidth="3" />
          <path d="M14 40 H66" stroke={stroke} strokeWidth="2.5" />
          <rect x="35" y="36" width="10" height="9" rx="2" fill="#FFD21E" stroke={stroke} strokeWidth="2" />
        </svg>
      );
    case 'shoes':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path
            d="M14 54 V34 L28 36 L40 46 H60 C66 46 68 50 68 54 V58 H14 Z"
            fill="#3B82F6"
            stroke={stroke}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="14" y="53" width="54" height="6" rx="2" fill="#FFFFFF" stroke={stroke} strokeWidth="2.5" />
          <line x1="31" y1="38" x2="36" y2="42" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="37" y1="41" x2="42" y2="45" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'money':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <rect x="12" y="24" width="56" height="32" rx="5" fill="#A7F3D0" stroke={stroke} strokeWidth="3" />
          <circle cx="40" cy="40" r="9" fill="#10B981" stroke={stroke} strokeWidth="2.5" />
          <text x="40" y="45" textAnchor="middle" fontSize="13" fontWeight="800" fill="#FFFFFF">¥</text>
          <circle cx="21" cy="40" r="2.5" fill="#059669" />
          <circle cx="59" cy="40" r="2.5" fill="#059669" />
        </svg>
      );
    case 'ticket':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path
            d="M12 26 H68 V36 A5 5 0 0 0 68 46 V56 H12 V46 A5 5 0 0 0 12 36 Z"
            fill="#FFD21E"
            stroke={stroke}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <line x1="50" y1="26" x2="50" y2="56" stroke={stroke} strokeWidth="2.5" strokeDasharray="4 4" />
          <line x1="22" y1="36" x2="42" y2="36" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
          <line x1="22" y1="45" x2="36" y2="45" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'key':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="28" cy="40" r="14" fill="#FFD21E" stroke={stroke} strokeWidth="3" />
          <circle cx="28" cy="40" r="5" fill="#FFFFFF" stroke={stroke} strokeWidth="2.5" />
          <line x1="42" y1="40" x2="68" y2="40" stroke={stroke} strokeWidth="6" strokeLinecap="round" />
          <line x1="58" y1="40" x2="58" y2="52" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
          <line x1="65" y1="40" x2="65" y2="49" stroke={stroke} strokeWidth="5" strokeLinecap="round" />
        </svg>
      );
    case 'cup':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <polygon
            points="22,18 58,18 52,64 28,64"
            fill="#FDE68A"
            stroke={stroke}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="19" y="14" width="42" height="6" rx="3" fill="#FFD21E" stroke={stroke} strokeWidth="2.5" />
          <line x1="25" y1="34" x2="55" y2="34" stroke="#D97706" strokeWidth="2.5" strokeDasharray="4 3" />
        </svg>
      );
    case 'plate':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <circle cx="40" cy="40" r="27" fill="#E2E8F0" stroke={stroke} strokeWidth="3" />
          <circle cx="40" cy="40" r="17" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="2.5" />
          <path d="M27 32 C30 27 35 25 40 25" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'knife':
      return (
        <svg viewBox="0 0 80 80" className={className} fill="none" aria-hidden="true">
          <path
            d="M14 58 L46 26 L56 32 L25 63 Z"
            fill="#CBD5E1"
            stroke={stroke}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect
            x="48"
            y="18"
            width="20"
            height="10"
            rx="4"
            transform="rotate(45 48 18)"
            fill="#92400E"
            stroke={stroke}
            strokeWidth="2.5"
          />
        </svg>
      );
  }
};
