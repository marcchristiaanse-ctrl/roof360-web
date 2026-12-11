// Is het scherm breed genoeg voor de computerversie (zijbalk, meer kolommen)?
// Op de telefoon (en een smal venster) blijft alles zoals het was.
import { useEffect, useState } from 'react';

export const BREED = '(min-width: 1024px)';

export function useBreed() {
  const [breed, setBreed] = useState(() => typeof window !== 'undefined' && window.matchMedia(BREED).matches);
  useEffect(() => {
    const m = window.matchMedia(BREED);
    const kijk = () => setBreed(m.matches);
    m.addEventListener('change', kijk);
    return () => m.removeEventListener('change', kijk);
  }, []);
  return breed;
}
