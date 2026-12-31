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

export const PhoneIcon = () => (
  <svg {...base}>
    <path d="M7.500 3h9a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM10.500 18h3" />
  </svg>
);

export const HomeIcon = () => (
  <svg {...base}>
    <path d="m3 11.500 9-7.500 9 7.500M5.500 9.500V20h13V9.500M10 20v-6h4v6" />
  </svg>
);

export const CoinIcon = () => (
  <svg {...base}>
    <path d="M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17ZM14.800 9c-.5-1-1.500-1.500-2.800-1.500-1.600 0-2.800.8-2.800 2.100 0 3 5.700 1.500 5.700 4.600 0 1.400-1.300 2.300-2.900 2.300-1.400 0-2.500-.6-3-1.600M12 6v12" />
  </svg>
);

export const WarnIcon = () => (
  <svg {...base} strokeWidth={2.4}>
    <path d="M12 4 2.500 20h19zM12 10.500v4.500M12 17.600v.1" />
  </svg>
);

export const CheckIcon = () => (
  <svg {...base} strokeWidth={2.6}>
    <path d="m5 12.500 4.500 4.500L19 7.500" />
  </svg>
);
