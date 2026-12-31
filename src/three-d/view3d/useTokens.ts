import { useEffect, useState } from 'react';

const read = () => {
  const style = getComputedStyle(document.documentElement);
  return {
    primary: style.getPropertyValue('--primary').trim(),
    primaryText: style.getPropertyValue('--primary-text').trim(),
  };
};

/** The selection colours, re-read when the theme changes. */
export function useTokens() {
  const [tokens, setTokens] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setTokens(read()));
    observer.observe(document.documentElement, { attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return tokens;
}
