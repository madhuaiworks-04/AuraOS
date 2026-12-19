# AuraOS Licensed Fonts

The primary branding font for AuraOS is **Belinda** (`font-family: 'Belinda'`).

Because Belinda is a licensed commercial typeface and is not included in the repository, `src/styles/tokens.css` is preconfigured with an `@font-face` hook pointing to:

- `/public/fonts/Belinda.woff2`
- `/public/fonts/Belinda.otf`

Until the licensed font files are placed in this directory, AuraOS gracefully falls back to an editorial serif stack (`Georgia, 'Times New Roman', serif`) for brand wordmarks and editorial headings, while using `Inter` for all interface elements.
