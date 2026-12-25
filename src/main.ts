import { createApp } from 'vue';
import App from './App.vue';
import { installTheme } from './theme.ts';
import './styles.css';
installTheme();
createApp(App).mount('#app');
