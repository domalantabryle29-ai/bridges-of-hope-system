import { collection, doc, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { money } from './billing';
import type { StockCategory, StockItem, StockMove } from '../types';

export const STOCK_CATEGORIES: { key: StockCategory; label: string }[] = [
  { key: 'medical', label: 'Medical' },
  { key: 'supplies', label: 'Supplies' },
  { key: 'food', label: 'Food' },
  { key: 'equipment', label: 'Equipment' },
];

export interface TemplateItem {
  key: string;
  name: string;
  category: string;
  unit: string;
  bring: number;
  note?: string;
}
const t = (key: string, category: string, bring: number, unit: string, name: string, note = ''): TemplateItem => ({ key, category, bring, unit, name, note });

// The "Things to bring for new residents" paper.
const SHARED: TemplateItem[] = [
  t('toothbrush', 'Essentials', 4, 'pcs', 'Plastic toothbrush', 'With cover'),
  t('toothpaste', 'Essentials', 3, 'tubes', 'Toothpaste'),
  t('soap', 'Essentials', 10, 'pcs', 'Bar bath soap', 'No liquid body wash'),
  t('shampoo', 'Essentials', 3, 'bottles', 'Shampoo', 'No glass bottles or sachets. Conditioner is not allowed'),
  t('deodorant', 'Essentials', 3, 'pcs', 'Deodorant roll-on or stick', 'No glass bottles, sachets, aerosol or body spray'),
  t('lotion', 'Essentials', 2, 'bottles', 'OFF lotion'),
  t('cottonbuds', 'Essentials', 2, 'packs', 'Cotton buds', 'No wooden cotton buds'),
  t('hairbrush', 'Essentials', 1, 'pc', 'Soft plastic hairbrush or comb', 'Small'),
  t('shaver', 'Essentials', 5, 'pcs', 'Shaver'),
  t('soapdish', 'Essentials', 1, 'pc', 'Soap dish', 'Bath soap container'),
  t('facetowel', 'Essentials', 10, 'pcs', 'Face towel or handkerchief', 'Medium'),
  t('bathtowel', 'Essentials', 2, 'pcs', 'Bath towel'),
  t('box', 'Essentials', 1, 'pc', 'Plastic 12-liter box', 'For toiletry stock'),
  t('vitamins', 'Essentials', 1, 'bottle', 'Vitamin C and B-complex'),
  t('nailcutter', 'Essentials', 1, 'pc', 'Nail cutter'),
  t('mask', 'Essentials', 10, 'pcs', 'KN95 face mask'),
  t('pillow', 'Beddings', 1, 'pc', 'Pillow'),
  t('pillowcase', 'Beddings', 2, 'pcs', 'Pillow case', 'Without zipper'),
  t('bedsheet', 'Beddings', 2, 'pcs', 'Fitted bedsheet', 'Single size'),
  t('blanket', 'Beddings', 2, 'pcs', 'Thick blanket', 'Single size'),
];
const MALE: TemplateItem[] = [
  t('pants', 'Clothing', 8, 'pairs', 'Pants or jogger pants'),
  t('shorts', 'Clothing', 8, 'pairs', 'Shorts', 'Sports or walking shorts, garterized, no strings'),
  t('collared', 'Clothing', 10, 'pcs', 'Collared shirts', 'Polo or polo shirt'),
  t('tshirt', 'Clothing', 12, 'pcs', 'Round neck t-shirts', 'Dark colored but not black'),
  t('underwear', 'Clothing', 15, 'pcs', 'Underwear', 'Brief or boxers'),
  t('socks', 'Clothing', 10, 'pairs', 'Socks', 'No black'),
  t('belt', 'Clothing', 1, 'pc', 'Plastic belt', 'No large metal buckle, preferably canvas'),
  t('shoes', 'Clothing', 2, 'pairs', 'Rubber shoes', 'Without shoelace, slip on'),
  t('slippers', 'Clothing', 1, 'pair', 'Rubber thong slippers'),
];
const FEMALE: TemplateItem[] = [
  t('pants', 'Clothing', 10, 'pairs', 'Pants or jogger pants'),
  t('pajamas', 'Clothing', 7, 'pairs', 'Pajamas', 'Thick material, dark colored, garterized, no strings'),
  t('collared', 'Clothing', 10, 'pcs', 'Collared shirts', 'Polo or polo shirt'),
  t('tshirt', 'Clothing', 12, 'pcs', 'Round neck t-shirts', 'Dark colored but not black'),
  t('jacket', 'Clothing', 1, 'pc', 'Jacket', 'No strings'),
  t('underwear', 'Clothing', 20, 'pcs', 'Underwear', 'No thongs or lace'),
  t('bra', 'Clothing', 10, 'pcs', 'Bra or sports bra', 'No underwire'),
  t('socks', 'Clothing', 16, 'pairs', 'Socks', 'No black'),
  t('shoes', 'Clothing', 1, 'pair', 'Rubber shoes', 'Without shoelace, slip on'),
  t('belt', 'Clothing', 1, 'pc', 'Plastic belt', 'No large metal buckle, preferably canvas'),
  t('slippers', 'Clothing', 1, 'pair', 'Rubber thong slippers'),
  t('pantyliner', 'Clothing', 6, 'packs', 'Panty liner'),
  t('napkin', 'Clothing', 6, 'packs', 'Sanitary napkin', 'Good for two to three months'),
];
export const thingsToBring = (sex: string) => [...SHARED, ...(sex === 'Female' ? FEMALE : MALE)];
export const BELONGING_GROUPS = ['Essentials', 'Beddings', 'Clothing', 'Other'];

/** Where a stock list lives: the facility's own, or one resident's belongings. */
export interface StockPlace {
  items: string[];
  moves: string[];
}
export const FACILITY: StockPlace = { items: ['stockItems'], moves: ['stockMoves'] };
export const belongingsOf = (residentId: string): StockPlace => ({
  items: ['residents', residentId, 'belongings'],
  moves: ['residents', residentId, 'belongingMoves'],
});
export const itemRef = (p: StockPlace, id: string) => doc(db, p.items[0]!, ...p.items.slice(1), id);
export const itemsCollection = (p: StockPlace) => collection(db, p.items[0]!, ...p.items.slice(1));
export const movesCollection = (p: StockPlace) => collection(db, p.moves[0]!, ...p.moves.slice(1));

export interface MoveInput {
  type: StockMove['type'];
  /** In and out: how many. Count: how many there really are. */
  qty: number;
  date: string;
  reason: string;
  by: string;
}

/** Changes one item's stock and writes its history line together, using the newest quantity in the database. */
export async function moveStock(place: StockPlace, itemId: string, m: MoveInput): Promise<number> {
  return runTransaction(db, async (tx) => {
    const ref = itemRef(place, itemId);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('This item no longer exists.');
    const item = snap.data() as StockItem;
    const change = money(m.type === 'in' ? m.qty : m.type === 'out' ? -m.qty : m.qty - item.qty);
    const balance = money(item.qty + change);
    if (balance < 0) throw new Error(`Only ${item.qty} in stock, so ${m.qty} cannot be taken out.`);
    tx.update(ref, {
      qty: balance,
      ...(m.type === 'in' ? { lastIn: { qty: m.qty, date: m.date } } : {}),
      ...(m.type === 'out' ? { lastOut: { qty: m.qty, date: m.date } } : {}),
    });
    tx.set(doc(movesCollection(place)), {
      itemId,
      itemName: item.name,
      type: m.type,
      change,
      balance,
      date: m.date,
      reason: m.reason,
      by: m.by,
      at: new Date().toISOString(),
    });
    return balance;
  });
}

export const isLow = (i: StockItem) => !i.hidden && i.min > 0 && i.qty <= i.min;
