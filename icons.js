const paths={
 operations:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
 overview:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M9 10h12"/>',
 intelligence:'<path d="M3 17l5-6 4 3 8-10M15 4h5v5"/>',
 agents:'<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 3v4M8 13h.01M16 13h.01M9 17h6"/>',
 experiments:'<path d="M9 3h6m-5 0v7l-6 9a1 1 0 0 0 1 2h14a1 1 0 0 0 1-2l-6-9V3M7 16h10"/>',
 resources:'<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 17.5h.01"/>',
 configuration:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor"/><circle cx="15" cy="17" r="3" fill="currentColor"/>',
 refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5 10a7 7 0 0 1 12-4l3 3M4 15l3 3a7 7 0 0 0 12-4"/>',
 about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
 arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
 link:'<path d="M10 14l4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/>',
};
export function icon(name){return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]??paths.about)+'</svg>'}
