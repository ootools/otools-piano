<script setup lang="ts">
defineProps<{ name: string; size?: number }>();
const paths: Record<string, string> = {
 play:'m8 5 11 7-11 7V5Z', pause:'M8 5v14M16 5v14', stop:'M6 6h12v12H6z',
 record:'M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
 piano:'M3 5h18v14H3zM7 5v8m5-8v8m5-8v8M8 13v6m7-6v6',
 chevron:'m9 5 7 7-7 7', plus:'M12 5v14M5 12h14', minus:'M5 12h14',
 volume:'m11 5-6 4H2v6h3l6 4V5Zm5 3c3 2 3 6 0 8m3-11c5 4 5 10 0 14',
 headphones:'M4 15v-3a8 8 0 0 1 16 0v3M4 13h3v7H4zm13 0h3v7h-3z',
 metronome:'m12 3 6 17H6L12 3ZM9 11l8-5M8 20h8',
 pedal:'M5 16h14l1 4H4l1-4Zm4 0 2-12h3l1 12',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
 upload:'M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5',
 loop:'m18 2 4 4-4 4M2 11V9a3 3 0 0 1 3-3h17M6 22l-4-4 4-4m16-3v4a3 3 0 0 1-3 3H2',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 edit:'m15 4 5 5M4 16 16 4a2 2 0 0 1 4 4L8 20H4v-4Z',
 close:'m6 6 12 12M6 18 18 6', check:'m5 12 4 4L19 6',
 help:'M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
 sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
 folder:'M3 7h7l2 2h9v11H3V7Zm0 0V4h6l3 3',
 spark:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z',
 keyboard:'M2 6h20v12H2zM5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M7 15h10',
 music:'M9 18V5l11-2v13M9 8l11-2M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0Zm11-2a3 2 0 1 1-6 0 3 2 0 0 1 6 0Z',
 refresh:'M20 10a8 8 0 1 0 0 5m0-12v7h-7', warning:'m12 3 10 18H2L12 3Zm0 6v5m0 3h.01',
};
</script>
<template><svg :width="size ?? 20" :height="size ?? 20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="paths[name] || paths.music" /></svg></template>
