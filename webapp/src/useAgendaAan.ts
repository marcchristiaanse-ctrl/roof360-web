// Staat de agenda aan voor de ingelogde medewerker? (eigenaar/beheerder kan hem per persoon uitzetten)
import { useEffect, useState } from 'react';
import { mijnAgendaAan } from './agenda';

export function useAgendaAan(tenantId: string | undefined): boolean {
  const [aan, setAan] = useState(true);
  useEffect(() => {
    if (!tenantId) return;
    let actief = true;
    mijnAgendaAan(tenantId).then(a => actief && setAan(a)).catch(() => undefined);
    return () => { actief = false; };
  }, [tenantId]);
  return aan;
}
