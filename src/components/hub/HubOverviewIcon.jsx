const paths = {
  home: 'M3 10l9-8 9 8v11h-6v-7H9v7H3Z',
  tick: 'M4 12l5 5L20 6',
  offers: 'M3 11V5Q3 3 5 3H11L21 13Q22 14 21 15L15 21Q14 22 13 21Z M7.5 7.5h.01',
  notification: 'M4 17Q6 14 6 10a6 6 0 1 1 12 0q0 4 2 7Z M10 20q2 3 4 0M12 2v1',
  message: 'M2 6Q2 4 4 4H20Q22 4 22 6V18Q22 20 20 20H4Q2 20 2 18Z M3 6l9 7 9-7',
  saved: 'M12 21C9 18 2 14 2 8.5C2 3 9 1 12 6C15 1 22 3 22 8.5C22 14 15 18 12 21Z',
  buying: 'M4 8H20L21 19Q21 21 19 21H5Q3 21 3 19Z M8 10V7a4 4 0 0 1 8 0v3',
  orders: 'M3 7l9-5 9 5v10l-9 5-9-5Z M3 7l9 5 9-5M12 12v10M8 4.5l9 5',
  wanted: 'M13 6L7 8H3v7h4l6 2 4 2V4Z M7 8v7l2 6H6l-2-6M20 9q3 3 0 6',
  add: 'M4 12h16M12 4v16',
  listings: 'M3 4h7v6H3ZM14 4h7v6h-7ZM3 14h7v6H3ZM14 14h7v6h-7Z',
  selling: 'M3 20V13h4v7ZM10 20V9h4v11ZM17 20V4h4v16Z',
  trend: 'M2 18l7-7 4 4 8-9M15 6h6v6',
  reviews: 'M12 2l3 6.4 7 1-5 5 .9 7-5.9-3.3-6 3.3 1-7-5-5 7-1Z',
  profile: 'M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0Z',
  settings: 'M3 7h18M3 17h18 M11 7a3 3 0 1 1-6 0a3 3 0 1 1 6 0M19 17a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  help: 'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01',
  support: 'M3 13v-2a9 9 0 0 1 18 0v5q0 5-8 5 M3 12h4v6H5q-2 0-2-2ZM21 12h-4v6h3',
  chevron: 'M9 6l6 6-6 6',
}

export default function HubOverviewIcon({ icon }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[icon]} />
    </svg>
  )
}
