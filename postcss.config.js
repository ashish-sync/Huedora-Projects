import autoprefixer from 'autoprefixer';
import minTextSize from './scripts/postcss/min-text-size.js';

export default {
  plugins: [
    // No screen text under 11px, also on laptop screens where the root size is 90%
    minTextSize(),
    autoprefixer(),
  ],
};
