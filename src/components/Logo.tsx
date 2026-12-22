export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <path d="M16 2.5 27.5 7v8.2c0 7-4.7 11.9-11.5 14.3C9.2 27.100 4.500 22.200 4.500 15.200V7z" fill="none" stroke="var(--color-sky)" strokeWidth="2.200" strokeLinejoin="round" />
      <path d="M8.500 18.500c2.500-2.600 5-2.600 7.500 0s5 2.600 7.500 0" fill="none" stroke="var(--color-cyan)" strokeWidth="2.200" strokeLinecap="round" />
      <circle cx="16" cy="11" r="2.600" fill="var(--color-moderate)" />
    </svg>
  );
}
export const Logo = () => (
  <span className="flex items-center gap-2.5 font-display text-lg font-bold"><Mark />SKYGUARD AI</span>
);
