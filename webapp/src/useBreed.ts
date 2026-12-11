// Is het scherm breed genoeg voor de computerversie (zijbalk, meer kolommen)?
// Op de telefoon (en een smal venster) blijft alles zoals het was.
import { useEffect, useState } from 'react';

export const BREED = '(min-width: 900px)';
// Breed genoeg om een lijst en de details naast elkaar te tonen (naast de zijbalk).
export const HEEL_BREED = '(min-width: 1200px)';

export function useBreed(vraag = BREED) {
  const [breed, setBreed] = useState(() => typeof window !== 'undefined' && window.matchMedia(vraag).matches);
  useEffect(() => {
    const m = window.matchMedia(vraag);
    const kijk = () => setBreed(m.matches);
    m.addEventListener('change', kijk);
    return () => m.removeEventListener('change', kijk);
  }, [vraag]);
  return breed;
}
