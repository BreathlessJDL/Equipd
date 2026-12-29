const paths = {arrow:'M5 12h14m-6-6 6 6-6 6',down:'m6 9 6 6 6-6',box:'m3 7 9-5 9 5v10l-9 5-9-5zm0 0 9 5 9-5m-9 5v10M7 5l9 5',chat:'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-6 4V5a1 1 0 0 1 1-1zM7 9h10M7 13h6',eye:'M2 12q10-16 20 0-10 16-20 0M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',star:'m12 2 3 6.6 7 .9-5.2 5 1.4 7L12 18l-6.2 3.5 1.4-7-5.2-5 7-.9z',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 7v.5',tag:'M3 3h9l10 10-9 9L3 12zM8 8h.1',edit:'M14 5l5 5M3 21l5-1 13-13-4-4L4 16z'}

export default function ReceiptIcon({ name, label = '' }) {
  const icon = name || (/message|chat/i.test(label) ? 'chat'
    : /listing|preview/i.test(label) ? 'eye' : /review$/i.test(label) ? 'star'
    : /edit/i.test(label) ? 'edit' : /order/i.test(label) ? 'box'
    : /offer/i.test(label) ? 'tag' : 'arrow')
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[icon]} /></svg>
}
