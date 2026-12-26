import React, { useState } from 'react';
import { Backpack, Coins, Hammer, Sparkles, Swords } from 'lucide-react';
import {
  ITEM_BY_ID,
  RIDER_WEAPONS,
  RPG_ITEMS,
  canAffordRecipe,
  getUpgradeCost,
  isWeaponUnlocked,
  type CourseProgressSummary,
  type ItemRarity,
  type RiderWeapon,
  type RpgSaveData,
} from '../data/riderRpgData';

interface RpgBlacksmithProps {
  save: RpgSaveData;
  courseProg: CourseProgressSummary;
  onCraftWeapon: (weapon: RiderWeapon) => void;
  onUpgradeWeapon: (weaponId: string) => void;
  onEquipWeapon: (weaponId: string) => void;
  layoutMode?: 'mobile' | 'desktop';
}

const RARITY_STYLES: Record<ItemRarity, string> = {
  common: 'bg-zinc-100 text-zinc-700 border-zinc-300',
  uncommon: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  rare: 'bg-sky-50 text-sky-800 border-sky-300',
  epic: 'bg-purple-50 text-purple-800 border-purple-300',
  legendary: 'bg-amber-100 text-amber-900 border-amber-500',
};

export const RpgBlacksmith: React.FC<RpgBlacksmithProps> = ({
  save,
  courseProg,
  onCraftWeapon,
  onUpgradeWeapon,
  onEquipWeapon,
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [tab, setTab] = useState<'forge' | 'upgrade' | 'bag'>('forge');
  const [toast, setToast] = useState<string | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((p) => (p === msg ? null : p)), 1800);
  };

  const forgeWeapons = RIDER_WEAPONS.filter((w) => w.source === 'forge');
  const ownedWeapons = RIDER_WEAPONS.filter((w) => isWeaponUnlocked(w, save, courseProg));
  const collectedItems = RPG_ITEMS.filter((it) => (save.inventory[it.id] || 0) > 0);
  const totalMaterialsCount = Object.values(save.inventory).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-3">
      {/* Blacksmith Header Banner */}
      <div className="rounded-3xl bg-[#1C1917] border-2 border-zinc-950 p-3.5 text-white flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-[#FFD21E] flex items-center gap-1.5">
            <Hammer className="w-3.5 h-3.5" />
            <span>Blacksmith Forge · 鍛冶屋</span>
          </div>
          <p className="text-[11px] text-zinc-300 mt-0.5 leading-snug">
            Smith monster relics, stones &amp; gems into stronger blades!
          </p>
        </div>
        <div className="px-3 py-1.5 rounded-2xl bg-zinc-900 border border-[#FFD21E]/60 text-[#FFD21E] font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 tabular-nums">
          <Coins className="w-3.5 h-3.5" />
          <span>{save.gold}g</span>
        </div>
      </div>

      {/* Sub-tabs: Forge | Upgrade | Bag */}
      <div className="grid grid-cols-3 gap-1.5">
        {[
          { id: 'forge' as const, label: `Forge (${forgeWeapons.length})`, icon: <Hammer className="w-3.5 h-3.5" /> },
          { id: 'upgrade' as const, label: `Upgrade (${ownedWeapons.length})`, icon: <Sparkles className="w-3.5 h-3.5" /> },
          { id: 'bag' as const, label: `Bag (${totalMaterialsCount})`, icon: <Backpack className="w-3.5 h-3.5" /> },
        ].map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[38px] rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1 ${
                active
                  ? 'bg-zinc-950 border-zinc-950 text-[#FFD21E]'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-950'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-400 px-3 py-2 text-xs font-extrabold text-emerald-900 text-center">
          {toast}
        </div>
      )}

      {/* FORGE WEAPONS TAB */}
      {tab === 'forge' && (
        <div className={isMobile ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
          {forgeWeapons.map((w) => {
            const crafted = save.craftedWeapons.includes(w.id);
            const equipped = save.equippedWeaponId === w.id;
            const recipe = w.recipe!;
            const affordable = !crafted && canAffordRecipe(save, recipe);
            return (
              <div
                key={w.id}
                className={`rounded-2xl border-2 p-3 space-y-2.5 ${
                  equipped
                    ? 'bg-[#FFFDF0] border-zinc-950'
                    : crafted
                    ? 'bg-white border-emerald-400'
                    : 'bg-white border-zinc-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl border-2 border-zinc-950 flex items-center justify-center shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${w.bladeLeftColor} 50%, ${w.bladeRightColor} 50%)`,
                      }}
                    >
                      <Swords className="w-4 h-4 text-zinc-950 drop-shadow-xs" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs text-zinc-950 truncate">{w.name}</div>
                      <div className="text-[10px] font-bold text-amber-700 tabular-nums">
                        +{w.atkBonus} ATK · +{Math.round(w.critBonus * 100)}% Crit
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded border shrink-0 ${RARITY_STYLES[w.rarity]}`}
                  >
                    {w.rarity}
                  </span>
                </div>

                <p className="text-[11px] text-zinc-600 leading-snug">{w.subtitle}</p>

                {/* Recipe Chips */}
                <div className="flex flex-wrap gap-1">
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border tabular-nums ${
                      save.gold >= recipe.gold
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {recipe.gold}g
                  </span>
                  {Object.entries(recipe.materials).map(([matId, need]) => {
                    const item = ITEM_BY_ID[matId];
                    const have = save.inventory[matId] || 0;
                    const ok = have >= need;
                    return (
                      <span
                        key={matId}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border tabular-nums ${
                          ok
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-zinc-50 border-zinc-200 text-zinc-500'
                        }`}
                      >
                        {item?.glyph} {item?.name || matId} {have}/{need}
                      </span>
                    );
                  })}
                </div>

                {crafted ? (
                  <button
                    type="button"
                    disabled={equipped}
                    onClick={() => {
                      onEquipWeapon(w.id);
                      flash(`Equipped ${w.name}!`);
                    }}
                    className={`w-full min-h-[36px] rounded-xl text-xs font-extrabold border-2 ${
                      equipped
                        ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                        : 'bg-zinc-950 border-zinc-950 text-white hover:bg-zinc-800'
                    }`}
                  >
                    {equipped ? 'Equipped' : 'Equip Blade'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!affordable}
                    onClick={() => {
                      onCraftWeapon(w);
                      flash(`Forged ${w.name}!`);
                    }}
                    className={`w-full min-h-[36px] rounded-xl text-xs font-extrabold border-2 flex items-center justify-center gap-1.5 ${
                      affordable
                        ? 'bg-[#FFD21E] hover:bg-amber-400 border-zinc-950 text-zinc-950 border-b-4 active:translate-y-[1px]'
                        : 'bg-zinc-100 border-zinc-200 text-zinc-400'
                    }`}
                  >
                    <Hammer className="w-3.5 h-3.5" />
                    <span>{affordable ? 'Smith Weapon!' : 'Need More Materials'}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* UPGRADE (+1 to +5) TAB */}
      {tab === 'upgrade' && (
        <div className={isMobile ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
          {ownedWeapons.map((w) => {
            const plus = save.weaponUpgrades[w.id] || 0;
            const max = plus >= 5;
            const cost = getUpgradeCost(w.id, plus);
            const affordable = !max && canAffordRecipe(save, cost);
            const totalAtk = w.atkBonus + plus * 4;
            return (
              <div key={w.id} className="rounded-2xl bg-white border-2 border-zinc-200 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-extrabold text-xs text-zinc-950 truncate">
                      {w.name} {plus > 0 && <span className="text-amber-600">+{plus}</span>}
                    </div>
                    <div className="text-[10px] font-bold text-zinc-500 tabular-nums">
                      Total +{totalAtk} ATK → Next +{totalAtk + (max ? 0 : 4)} ATK
                    </div>
                  </div>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-zinc-100 text-zinc-800 shrink-0 tabular-nums">
                    Lv.{plus}/5
                  </span>
                </div>

                {!max && (
                  <div className="flex flex-wrap gap-1">
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border tabular-nums ${
                        save.gold >= cost.gold
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {cost.gold}g
                    </span>
                    {Object.entries(cost.materials).map(([matId, need]) => {
                      const item = ITEM_BY_ID[matId];
                      const have = save.inventory[matId] || 0;
                      return (
                        <span
                          key={matId}
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border tabular-nums ${
                            have >= need
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                              : 'bg-zinc-50 border-zinc-200 text-zinc-500'
                          }`}
                        >
                          {item?.glyph} {item?.name} {have}/{need}
                        </span>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  disabled={max || !affordable}
                  onClick={() => {
                    onUpgradeWeapon(w.id);
                    flash(`Upgraded ${w.name} to +${plus + 1}!`);
                  }}
                  className={`w-full min-h-[36px] rounded-xl text-xs font-extrabold border-2 ${
                    max
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : affordable
                      ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950 border-b-4 active:translate-y-[1px]'
                      : 'bg-zinc-100 border-zinc-200 text-zinc-400'
                  }`}
                >
                  {max ? 'MAX +5' : affordable ? `Enhance to +${plus + 1}` : 'Need Materials'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* COLLECTIBLES BAG TAB */}
      {tab === 'bag' && (
        <div className="space-y-2.5">
          {collectedItems.length === 0 ? (
            <div className="rounded-3xl bg-white border-2 border-dashed border-zinc-300 p-6 text-center space-y-1">
              <div className="font-extrabold text-sm text-zinc-900">Your Relic Bag is empty</div>
              <p className="text-xs text-zinc-500">
                Fight monster waves on the World Map to collect stones, gems, ores &amp; boss relics!
              </p>
            </div>
          ) : (
            <div className={isMobile ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-3 gap-2'}>
              {collectedItems.map((it) => {
                const count = save.inventory[it.id] || 0;
                return (
                  <div
                    key={it.id}
                    className={`rounded-2xl border p-2.5 space-y-1 ${RARITY_STYLES[it.rarity]}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-base font-extrabold" style={{ color: it.color }}>
                        {it.glyph}
                      </span>
                      <span className="font-mono text-xs font-extrabold tabular-nums">×{count}</span>
                    </div>
                    <div className="font-extrabold text-[11px] leading-tight truncate">{it.name}</div>
                    <div className="jp-font text-[10px] opacity-80 truncate">{it.jpName}</div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="text-[11px] text-zinc-500 text-center">
            Discovered {collectedItems.length} / {RPG_ITEMS.length} total stones, gems &amp; relics
          </div>
        </div>
      )}
    </div>
  );
};
