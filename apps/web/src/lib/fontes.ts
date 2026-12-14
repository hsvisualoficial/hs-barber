import localFont from 'next/font/local';

// As fontes ficam no projeto: a publicação não depende do Google responder.
export const figtree = localFont({ src: '../fonts/figtree.woff2', weight: '300 900', display: 'swap' });
export const inter = localFont({ src: '../fonts/inter.woff2', weight: '100 900', variable: '--font-inter', display: 'swap' });
