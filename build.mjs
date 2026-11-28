import { build } from 'esbuild';
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'iife', outfile: 'public/app.bundle.js', target: 'es2020' });
console.log('built public/app.bundle.js');
