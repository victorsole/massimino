/**
 * Dark mode in one place.
 *
 * Components keep their normal classes (`bg-white`, `text-gray-700`). Each class reads a CSS variable,
 * and `.dark` on <html> changes the variables. The role matters: `bg-white` becomes a dark card while
 * `text-white` stays white, so buttons and pictures with white text need nothing.
 * Never write a hex colour in a component: it does not follow.
 */
const plugin = require('tailwindcss/plugin');
const palette = require('tailwindcss/colors');

const petrol = { 50: '#F1F5F8', 100: '#E0E9EF', 200: '#C1D3DF', 300: '#94B2C6', 400: '#6489A3', 500: '#3D6A85', 600: '#2B5069', 700: '#24475D', 800: '#1E3D52', 900: '#172F40', 950: '#0F202C' };
const gray = { ...palette.gray, 500: '#606774' };
const HUES = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'emerald', 'teal', 'cyan', 'sky', 'indigo', 'violet', 'purple', 'fuchsia', 'pink', 'rose'];

// name: [light, dark], per role. What is not here is the same in both modes.
const bg = {
  white: ['#FFFDF8', '#182934'],
  'gray-50': [gray[50], '#1D303C'],
  'gray-100': [gray[100], '#243945'],
  'gray-200': [gray[200], '#2F4653'],
  'gray-300': [gray[300], '#3D5563'],
  'blue-50': [petrol[50], '#1B3240'],
  'blue-100': [petrol[100], '#21404F'],
  'blue-200': [petrol[200], '#2A4E61'],
  'brand-primary': ['#2B5069', '#34627F'],
  'brand-primary-dark': ['#1E3D52', '#2A5069'],
  'brand-secondary': ['#FBF8F2', '#0F1C25'],
  'brand-secondary-dark': ['#F3EEE4', '#14242E'],
  'brand-card': ['#FFFDF8', '#182934'],
};
const text = {
  'gray-300': [gray[300], '#5B7584'],
  'gray-400': [gray[400], '#8A9BA6'],
  'gray-500': [gray[500], '#A3B2BC'],
  'gray-600': [gray[600], '#B7C4CC'],
  'gray-700': [gray[700], '#CDD7DD'],
  'gray-800': [gray[800], '#DFE6EA'],
  'gray-900': [gray[900], '#EFF3F5'],
  black: ['#000000', '#EFF3F5'],
  'blue-500': [petrol[500], '#8DB9D2'],
  'blue-600': [petrol[600], '#9CC4DA'],
  'blue-700': [petrol[700], '#AECFE1'],
  'blue-800': [petrol[800], '#C1DBE9'],
  'blue-900': [petrol[900], '#D6E7F0'],
  'brand-primary': ['#2B5069', '#9CC4DA'],
  'brand-primary-light': ['#3D6A85', '#8DB9D2'],
  'brand-primary-dark': ['#1E3D52', '#C1DBE9'],
};
const border = {
  'gray-50': [gray[50], '#1D303C'],
  'gray-100': [gray[100], '#263B47'],
  'gray-200': [gray[200], '#2F4653'],
  'gray-300': [gray[300], '#45606F'],
  'gray-400': [gray[400], '#5B7584'],
  'blue-100': [petrol[100], '#21404F'],
  'blue-200': [petrol[200], '#2F566A'],
  'blue-300': [petrol[300], '#3F6C84'],
  'brand-primary': ['#2B5069', '#7FAEC8'],
  'brand-primary-light': ['#3D6A85', '#6E9DB7'],
  'brand-primary-dark': ['#1E3D52', '#9CC4DA'],
  'brand-secondary': ['#FBF8F2', '#0F1C25'],
};
for (const h of HUES) {
  const c = palette[h];
  bg[`${h}-50`] = [c[50], mix(c[900], '#182934', 0.3)];
  bg[`${h}-100`] = [c[100], mix(c[900], '#182934', 0.5)];
  bg[`${h}-200`] = [c[200], mix(c[800], '#182934', 0.6)];
  bg[`${h}-600`] = [c[700], c[700]];
  bg[`${h}-700`] = [c[800], c[800]];
  text[`${h}-500`] = [c[500], c[400]];
  // Tailwind's 600 is too light for most of these hues on cream, as text and under white text
  text[`${h}-600`] = [c[700], mix(c[300], c[400], 0.4)];
  text[`${h}-700`] = [c[700], c[300]];
  text[`${h}-800`] = [c[800], c[200]];
  text[`${h}-900`] = [c[900], c[100]];
  border[`${h}-100`] = [c[100], mix(c[800], '#182934', 0.4)];
  border[`${h}-200`] = [c[200], mix(c[800], '#182934', 0.6)];
  border[`${h}-300`] = [c[300], mix(c[700], '#182934', 0.7)];
}

function channels(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function mix(a, b, part) {
  const [x, y] = [channels(a), channels(b)];
  return '#' + x.map((v, i) => Math.round(v * part + y[i] * (1 - part)).toString(16).padStart(2, '0')).join('');
}

/** { 'gray-50': … } as Tailwind wants it: { gray: { 50: 'rgb(var(--bg-gray-50) / <alpha-value>)' } } */
function classes(role, set) {
  const out = {};
  for (const name of Object.keys(set)) {
    const value = `rgb(var(--${role}-${name}) / <alpha-value>)`;
    const dash = name.indexOf('-');
    if (dash < 0) out[name] = value;
    else (out[name.slice(0, dash)] ??= {})[name.slice(dash + 1)] = value;
  }
  return out;
}

const variables = (mode) => ({
  // How much of a chart or team colour stays when it is used for text: see readableColour() in src/lib/theme.ts
  '--accent-kept': mode ? '45%' : '100%',
  ...Object.fromEntries(
    Object.entries({ bg, text, border }).flatMap(([role, set]) =>
      Object.entries(set).map(([name, pair]) => [`--${role}-${name}`, channels(pair[mode]).join(' ')])
    )
  ),
});

const textColor = classes('text', text);
// shadcn's own text-primary: as background it stays petrol, as text it must be readable
textColor.primary = { DEFAULT: textColor.brand.primary };

module.exports = {
  pairs: { bg, text, border },
  roles: {
    backgroundColor: classes('bg', bg),
    gradientColorStops: classes('bg', bg),
    ringOffsetColor: classes('bg', bg),
    textColor,
    placeholderColor: classes('text', text),
    borderColor: classes('border', border),
    divideColor: classes('border', border),
    ringColor: classes('border', border),
    fill: { gray: textColor.gray, brand: textColor.brand },
    stroke: { gray: { 200: 'rgb(var(--border-gray-200))', 300: 'rgb(var(--border-gray-300))' }, brand: textColor.brand },
  },
  darkPlugin: plugin(({ addBase }) => addBase({ ':root': variables(0), '.dark': variables(1) })),
};
