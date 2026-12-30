import { useMemo } from 'react';
import { useAuth } from '../auth/AuthContext';
import { DEFAULT_REMINDERS, buildAlerts } from './alerts';
import { canBill, canViewStock } from './permissions';
import { useSetting } from './settings';
import { useCollection } from './useCollection';
import type { Bill, CalendarEvent, Payment, Resident, StockItem } from '../types';

/** Every alert the signed-in person should see. Lists they may not open are never requested. */
export function useAlerts() {
  const { profile } = useAuth();
  const role = profile?.role;
  const bill = !!role && canBill(role);
  const residents = useCollection<Resident>('residents');
  const events = useCollection<CalendarEvent>('events');
  const bills = useCollection<Bill>('bills', undefined, 'asc', undefined, bill);
  const payments = useCollection<Payment>('payments', undefined, 'asc', undefined, bill);
  const stock = useCollection<StockItem>('stockItems', undefined, 'asc', undefined, !!role && canViewStock(role));
  const { value } = useSetting('reminders', DEFAULT_REMINDERS);
  const alerts = useMemo(
    () =>
      profile
        ? buildAlerts(
            { residents: residents.data, events: events.data, bills: bills.data, payments: payments.data, stock: stock.data, leadDays: value.leadDays },
            profile,
          )
        : [],
    [profile, residents.data, events.data, bills.data, payments.data, stock.data, value.leadDays],
  );
  return { alerts, leadDays: value.leadDays, loading: residents.loading };
}
