import { ref } from 'vue';
import zh from '../../i18n/zh.json';
import en from '../../i18n/en.json';
export type MessageKey = keyof typeof zh;
function initial(): 'zh' | 'en' {
 try { const stored = localStorage.getItem('otools-piano:language'); if (stored === 'zh' || stored === 'en') return stored; } catch {}
 return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
}
export const locale = ref<'zh' | 'en'>(initial());
export function t(key: MessageKey): string { return (locale.value === 'zh' ? zh : en)[key]; }
export function toggleLanguage() {
 locale.value = locale.value === 'zh' ? 'en' : 'zh';
 document.documentElement.lang = locale.value === 'zh' ? 'zh-CN' : 'en';
 try { localStorage.setItem('otools-piano:language', locale.value); } catch {}
}
document.documentElement.lang = locale.value === 'zh' ? 'zh-CN' : 'en';
