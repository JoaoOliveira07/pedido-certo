/** Ícones desenhados para a demo, na mesma grade de 24 e com o mesmo traço. */
const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export const BankIcon = () => (
  <svg {...base}>
    <path d="M3 9.5 12 4l9 5.5M4.5 20h15M6.5 10v7M10.2 10v7M13.8 10v7M17.5 10v7" />
  </svg>
);

export const ShopIcon = () => (
  <svg {...base}>
    <path d="M4 10v10h16V10M3 9l2-5h14l2 5c0 3-4.5 3-4.5 0 0 3-4.5 3-4.5 0 0 3-4.5 3-4.5 0C7.500 12 3 12 3 9ZM10 20v-5h4v5" />
  </svg>
);

export const StockIcon = () => (
  <svg {...base}>
    <path d="M3 20V9l9-5 9 5v11M7 20v-7h10v7M7 16.500h10" />
  </svg>
);

export const BoxIcon = () => (
  <svg {...base}>
    <path d="m4 7.500 8-4 8 4v9l-8 4-8-4zM4 7.500l8 4 8-4M12 11.500v9" />
  </svg>
);

export const BellIcon = () => (
  <svg {...base}>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4" />
  </svg>
);

export const CheckIcon = () => (
  <svg {...base} strokeWidth={2.6}>
    <path d="m5 12.500 4.500 4.500L19 7.500" />
  </svg>
);
