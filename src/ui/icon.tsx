const P = {
  tick: '<path d="M5 12.500l4.500 4.500L19 7.500"></path>',
  fwd: '<path d="M9 5l7 7-7 7"></path>',
  move: '<rect x="5" y="3" width="14" height="14" rx="3"></rect><path d="M5 11h14M8.5 21l2-4M15.500 21l-2-4M9 14h.01M15 14h.01"></path>',
  stay: '<path d="M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-8v6"></path><circle cx="6.500" cy="12" r="1.500"></circle>',
  spot: '<path d="M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"></path><circle cx="12" cy="9.500" r="2.500"></circle>',
  meal: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21v-8M17 13c-2.500 0-3-2-3-4.500S15.500 3 17 3z"></path>',
  back: '<path d="M15 5l-7 7 7 7"></path>',
  plus: '<path d="M12 5v14M5 12h14"></path>',
  minus: '<path d="M5 12h14"></path>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"></path>',
  user: '<circle cx="12" cy="8" r="4"></circle><path d="M4 21c0-4 3.500-6.500 8-6.500s8 2.500 8 6.500"></path>',
  invite: '<circle cx="9" cy="8" r="3.500"></circle><path d="M2.500 20c0-3.500 2.800-5.500 6.500-5.500s6.500 2 6.500 5.500M19 8v6M16 11h6"></path>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"></path>',
  check: '<path d="M4 6l1.500 1.500L8 5M4 13l1.500 1.500L8 12M12 6.500h8M12 13.500h8M12 20h8M5 20h1"></path>',
  yen: '<circle cx="12" cy="12" r="9"></circle><path d="M8.500 7l3.500 5 3.500-5M12 12v5M9 12.500h6M9 15h6"></path>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  sort: '<path d="M8 4v16M4.500 16.500L8 20l3.500-3.500M16 20V4M12.500 7.500L16 4l3.500 3.500"/>',
  edit: '<path d="M4 20l1-4L16.500 4.500l3 3L8 19l-4 1z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  map: '<path d="M9 4L3.500 6v14L9 18l6 2 5.500-2V4L15 6 9 4zM9 4v14M15 6v14"/>',
  link: '<path d="M10 14l9-9M13 5h6v6M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
  book: '<path d="M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20"/>',
  other: '<circle cx="6" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="18" cy="12" r="1.200"/>',
  cal: '<rect x="4" y="5.500" width="16" height="14.500" rx="2.500"/><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4"/>',
};
export type IconName = keyof typeof P;
export const Icon = ({ n, s = 20 }: { n: IconName; s?: number }) => (
  <svg aria-hidden="true" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }} dangerouslySetInnerHTML={{ __html: P[n] }} />
);
